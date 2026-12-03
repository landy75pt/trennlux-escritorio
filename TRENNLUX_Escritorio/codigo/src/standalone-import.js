// Importação do ZIP criado por «Exportar TRENNLUX» (migracao/exportar.js).
// O ficheiro é lido no navegador do titular e cada parte é enviada para aqui;
// os dados vão diretamente do computador do escritório para o R2 da conta.
// Nunca substitui o que já existe: repetir a importação só completa o que faltar.
const importSafe=s=>typeof s==='string'&&/^[\w.-]{1,200}$/.test(s)&&!/^\.+$/.test(s);
async function importPut(bucket,key,body,options={}){
 const done=await bucket.put(key,body,{...options,onlyIf:{etagDoesNotMatch:'*'}});
 return done?'gravado':'já existia';
}
async function importEntry(req,env,prefix){
 const bucket=env.BUCKET,name=decodeURIComponent(req.headers.get('X-Import-Path')||'');
 const parts=name.split('/');
 if(!parts.every(importSafe))return {status:400,error:'Caminho inválido.'};
 // Ficheiros seguem em fluxo para o R2 (sem carregar tudo em memória); só o JSON é lido.
 const bytes=req.body,asJson=async()=>JSON.parse(await req.text());
 const [area,a,b,c,d]=parts;
 if(name==='office/api.json'){const v=await asJson();if(!v?.state?.clients)return {status:422,error:'Estado do escritório inválido.'};return {result:await importPut(bucket,prefix+'office/state.json',JSON.stringify(v.state))}}
 if(name==='clients/clients.json'){
  const rows=await asJson();if(!Array.isArray(rows))return {status:422,error:'Lista de clientes inválida.'};
  let n=0;for(const row of rows){if(!importSafe(row?.id))continue;const {rev,...client}=row;if(await importPut(bucket,prefix+'clients/'+row.id,JSON.stringify(client))==='gravado')n++}
  return {result:n+' clientes gravados'};
 }
 if(area==='files'&&parts.length===2)return {result:await importPut(bucket,prefix+'files/'+a,bytes)};
 if(area==='office'&&a==='photos'&&parts.length===3&&/^[a-f0-9]{64}$/.test(b))return {result:await importPut(bucket,prefix+'office/photos/'+b,bytes)};
 if(area==='payroll'&&parts.length===3&&b==='state.json'){
  const state=(await asJson())?.state;if(!state||typeof state!=='object')return {status:422,error:'Estado da empresa inválido.'};
  // A exportação junta os dados base do cliente à empresa; guardar só o que é próprio da empresa.
  const base=await payrollKnownCompany(bucket,prefix,a).catch(()=>null);
  if(base&&state.company)for(const [k,v] of Object.entries(base))if(k!=='active'&&state.company[k]===v)delete state.company[k];
  return {result:await importPut(bucket,prefix+'payroll/companies/'+a+'/state.json',JSON.stringify(state),{customMetadata:{accountingStatus:state.company?.active===false?'inactive':'active'}})};
 }
 if(area==='payroll'&&parts.length===4&&b==='files')return {result:await importPut(bucket,prefix+'payroll/companies/'+a+'/files/'+c,bytes)};
 if(area==='express'&&parts.length===3&&b==='ledger.json'){
  const s=await asJson();if(!s?.projects||!s.accounts||!s.roles)return {status:422,error:'Contabilidade Express inválida.'};
  return {result:await importPut(bucket,prefix+'express/'+a+'/ledger.json',JSON.stringify({...s,exSchema:3}))};
 }
 if(area==='express'&&parts.length===5&&c==='files')return {result:await importPut(bucket,prefix+'express/'+a+'/'+b+'/files/'+d,bytes)};
 if(area==='express'&&parts.length===4&&b==='evidence'&&/^[a-f0-9]{64}\.json$/.test(c)){
  const v=await asJson();if(typeof v?.text!=='string')return {status:422,error:'Texto lido inválido.'};
  return {result:await importPut(bucket,prefix+'express/'+a+'/evidence/'+c.slice(0,-5),v.text)};
 }
 if(name==='payroll/directory.json')return {result:'reconstruída a partir das empresas'};
 return {result:'ignorado'};
}
async function importRoute(req,env,url,prefix){
 if(req.method==='GET')return new Response(importPage,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('X-RAV-Write')!=='1')return Response.json({},{status:403});
 try{const r=await importEntry(req,env,prefix);return Response.json(r,{status:r.status||200})}
 catch(e){return Response.json({error:'Não foi possível gravar esta parte.'},{status:500})}
}
const importPage=`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Importar dados · TRENNLUX Escritório</title>
<style>body{font:16px/1.5 system-ui;background:#f6f2ec;color:#221d17;max-width:640px;margin:40px auto;padding:0 20px}h1{font-size:24px}
.card{background:#fff;border:1px solid #e7dfd3;border-radius:14px;padding:18px 20px;margin:16px 0}button{font:inherit;font-weight:700;padding:10px 18px;border-radius:12px;border:1px solid #b8821f;background:linear-gradient(180deg,#f3c75a,#e0a93a);color:#28231c}
button:disabled{opacity:.5}.bar{height:8px;border-radius:4px;background:#efe6d6;margin-top:12px}.bar div{height:8px;border-radius:4px;background:#e0a93a;width:0}#log{font-size:13px;color:#736a5f;white-space:pre-wrap;max-height:240px;overflow:auto}</style>
<h1>Importar os dados do escritório</h1>
<div class="card"><p>Escolhe o ficheiro <b>TRENNLUX-dados-AAAA-MM-DD.zip</b> criado pelo botão «Exportar TRENNLUX» no programa antigo.</p>
<input type="file" id="zip" accept=".zip"> <p><button id="go" disabled>Importar</button></p>
<div class="bar"><div id="bar"></div></div><p id="st"></p></div>
<div class="card" id="log" hidden></div><p><a href="/escritorio">← Voltar ao escritório</a></p>
<script>
const $=id=>document.getElementById(id),log=t=>{$('log').hidden=false;$('log').textContent+=t+'\\n'};
$('zip').onchange=()=>$('go').disabled=!$('zip').files[0];
function entries(buf){
 const v=new DataView(buf),u8=new Uint8Array(buf),dec=new TextDecoder();let e=buf.byteLength-22;
 while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('Não é um ficheiro ZIP válido.');
 const count=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const out=[];
 for(let i=0;i<count;i++){
  if(v.getUint32(p,true)!==0x02014b50)throw Error('ZIP danificado.');
  if(v.getUint16(p+10,true)!==0)throw Error('Este ZIP foi comprimido de novo. Usa o ficheiro original.');
  const size=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
  const name=dec.decode(u8.subarray(p+46,p+46+nl)),start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true);
  out.push({name:name.replace(/^TRENNLUX-dados\\//,''),data:u8.subarray(start,start+size)});p+=46+nl+xl+cl;
 }
 return out;
}
$('go').onclick=async()=>{
 $('go').disabled=true;$('log').textContent='';
 try{
  $('st').textContent='A ler o ficheiro…';
  const all=entries(await $('zip').files[0].arrayBuffer()),by=new Map(all.map(x=>[x.name,x])),json=n=>JSON.parse(new TextDecoder().decode(by.get(n).data));
  if(!by.has('manifest.json')||!by.has('office/api.json'))throw Error('Este ZIP não foi criado pelo «Exportar TRENNLUX».');
  // Contabilidade Express: reconstruir o livro de cada empresa a partir dos projetos.
  const ledgers=[];
  for(const n of by.keys()){const m=n.match(/^express\\/([\\w-]+)\\/api\\.json$/);if(!m)continue;
   const api=json(n),projects={};
   for(const pr of api.projects||[]){const k='express/'+m[1]+'/projects/'+pr.id+'.json';if(by.has(k))projects[pr.id]=json(k).project}
   ledgers.push({name:'express/'+m[1]+'/ledger.json',data:new TextEncoder().encode(JSON.stringify({accounts:api.accounts,roles:api.roles,ownerNames:api.ownerNames||'',rules:{},projects}))});
  }
  const rank=n=>n==='office/api.json'?0:n==='clients/clients.json'?1:/^payroll\\/[^/]+\\/state\\.json$/.test(n)?2:3;
  const queue=[...all.filter(x=>x.name!=='manifest.json'&&!/^express\\/[^/]+\\/(api\\.json|projects\\/)/.test(x.name)),...ledgers].sort((a,b)=>rank(a.name)-rank(b.name));
  let done=0,failed=0;
  const send=async x=>{
   for(let t=0;t<3;t++){
    try{const r=await fetch('/escritorio/importar',{method:'POST',headers:{'X-RAV-Write':'1','X-Import-Path':encodeURIComponent(x.name),'Content-Type':'application/octet-stream'},body:x.data});
     const v=await r.json().catch(()=>({}));if(r.ok){if(rank(x.name)<3||/ledger/.test(x.name)||v.result==='ignorado')log(x.name+': '+v.result);return}
     if(r.status<500){failed++;log('FALHOU '+x.name+': '+(v.error||r.status));return}}catch{}
    await new Promise(r=>setTimeout(r,1000*(t+1)));
   }
   failed++;log('FALHOU '+x.name+': sem resposta');
  };
  for(const x of queue.filter(x=>rank(x.name)<3)){await send(x);done++}
  const rest=queue.filter(x=>rank(x.name)===3);let i=0;
  const worker=async()=>{while(i<rest.length){const x=rest[i++];await send(x);done++;$('bar').style.width=Math.round(done/queue.length*100)+'%';$('st').textContent=done+' de '+queue.length+' partes'}};
  await Promise.all([worker(),worker(),worker()]);
  $('bar').style.width='100%';
  $('st').textContent=failed?'Concluído com '+failed+' falhas. Carrega outra vez em Importar para tentar de novo: o que já está gravado não é repetido.':'Importação concluída: '+done+' partes. Já podes voltar ao escritório.';
 }catch(e){$('st').textContent=e.message}
 $('go').disabled=false;
};
</script></html>`;
// Página da mudança, pensada para o iPhone: cria o marcador «Exportar TRENNLUX»
// sem computador e explica a exportação e a importação passo a passo.
function moveRoute(){
 const code='javascript:'+encodeURIComponent(exportSource.split('\n').filter(l=>!l.trim().startsWith('//')).join('\n'));
 return new Response(movePage.replace('__CODE__',()=>JSON.stringify(code).replace(/</g,'\\u003c')),{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
const movePage=`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mudança · TRENNLUX Escritório</title>
<style>*{box-sizing:border-box}body{font:17px/1.5 -apple-system,system-ui;background:#f6f2ec;color:#221d17;max-width:620px;margin:0 auto;padding:24px 18px 60px}h1{font-size:26px;margin:8px 0 4px}
.step{background:#fff;border:1px solid #e7dfd3;border-radius:16px;padding:16px 18px;margin:14px 0}.n{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#2f2920;color:#ecc343;font-weight:700;margin-right:8px}
h2{font-size:19px;margin:0 0 8px;display:flex;align-items:center}ol{padding-left:22px;margin:6px 0}li{margin:6px 0}
.btn{display:block;width:100%;text-align:center;font:inherit;font-weight:700;padding:14px;border-radius:14px;border:1px solid #b8821f;background:linear-gradient(180deg,#f3c75a,#e0a93a);color:#28231c;text-decoration:none;margin-top:10px}
.ok{color:#2e7d32;font-weight:600}.muted{color:#736a5f;font-size:15px}</style>
<h1>Mudança dos dados</h1><p class="muted">Faz-se uma só vez, no iPhone, no <b>Safari</b>. Se abriste esta página dentro de outra app, abre-a primeiro no Safari.</p>
<div class="step"><h2><span class="n">1</span>Copiar o botão de exportação</h2>
<button class="btn" id="copy">Copiar código</button><p id="copied" class="ok" hidden>Copiado. Segue para o passo 2.</p></div>
<div class="step"><h2><span class="n">2</span>Guardar como marcador</h2><ol>
<li>Nesta página, toca em <b>Partilhar</b> (o quadrado com a seta para cima) e depois em <b>Adicionar marcador</b> → <b>Guardar</b>.</li>
<li>Toca no ícone <b>Marcadores</b> (o livro aberto) → <b>Editar</b> e toca no marcador que acabaste de criar.</li>
<li>Muda o nome para <b>Exportar TRENNLUX</b>.</li>
<li>Apaga o endereço que lá está, toca no campo, escolhe <b>Colar</b> e depois <b>OK</b>.</li></ol></div>
<div class="step"><h2><span class="n">3</span>Exportar do programa antigo</h2><ol>
<li>Abre o programa antigo: <a href="https://rav-assist-trennlux.silva725678.chatgpt.site/escritorio">rav-assist-trennlux…chatgpt.site/escritorio</a> (com a sessão iniciada).</li>
<li>Toca na barra de endereço, escreve <b>Exportar</b> e toca no marcador <b>Exportar TRENNLUX</b> que aparece na lista.</li>
<li>Aparece uma caixa escura em baixo. Espera por <b>«Concluído»</b> e toca em <b>Transferir</b> quando o iPhone perguntar.</li></ol>
<p class="muted">O ficheiro fica em Ficheiros › Transferências. A exportação só lê: não altera nada no programa antigo.</p></div>
<div class="step"><h2><span class="n">4</span>Importar aqui</h2>
<a class="btn" href="/escritorio/importar">Abrir a importação</a>
<p class="muted">Toca em <b>Escolher ficheiro</b> → <b>Procurar</b> → <b>Transferências</b>, escolhe <b>TRENNLUX-dados-…zip</b> e toca em <b>Importar</b>.</p></div>
<script>const code=__CODE__;document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(code)}catch{const t=document.createElement('textarea');t.value=code;document.body.append(t);t.select();document.execCommand('copy');t.remove()}document.getElementById('copied').hidden=false};</script></html>`;
