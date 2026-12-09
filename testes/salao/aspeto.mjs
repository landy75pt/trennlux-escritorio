// Aspeto por empresa (07.12.2026): a Marisa fica igual, a Flávia (flaviapereira.taskio.ch) tem o dela.
// Corre sozinho: node testes/salao/aspeto.mjs   (FLAVIA_CODIGO=<código>; SHOTS=<pasta> guarda capturas do iPhone)
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8797,B='http://127.0.0.1:'+PORT,TOK='/tmp/aspeto-tokens.json';
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const via=async(host,path,extra={})=>fetch(B+path,{redirect:'manual',headers:{...await sign('GET',host,path),...extra}});
try{
 // A página da Marisa antes desta alteração (commit anterior), tal como estava.
 const antes=execSync('git show 285b042:cloudflare/standalone.js',{maxBuffer:1<<28}).toString().split('\n');
 // 08.12.2026: o ícone passou a «taskio» para todas; nas páginas da Marisa só muda o endereço do ícone (?v=taskio5).
 const lit=n=>{const l=antes.find(x=>x.startsWith('const '+n+'='));const v=JSON.parse(l.slice(l.indexOf('=')+1).replace(/;\s*$/,''));return typeof v==='string'?v.replace(/\?v=(marisa4|taskio2|taskio5)/g,'?v=icone6'):v};
 const marisaAgora=JSON.parse(fs.readFileSync(new URL('../../cloudflare/standalone.js',import.meta.url),'utf8').split('\n').find(x=>x.startsWith('const salonHTML=')).slice(16).replace(/;\s*$/,''));
 const marisaHTML=lit('salonHTML'),marisaLogin=lit('salonLoginHTML'),marisaBook=lit('salonBookHTML');
 let r=await via('marisa.taskio.ch','/salao');{const mh=await r.text();ok(mh.includes('id="info"')&&mh.includes('rel="manifest"')&&mh.includes('id="inst"')&&mh.includes('id="dona"')&&mh.includes('<div id="ab"')&&!mh.includes('id="abre"')&&!/FP Aesthetic|Flávia|Wetzikon/.test(mh)&&mh.includes('Kosmetik by Marisa'),'app única da Marisa (08.12): página pública com as pétalas dela, nada da Flávia');
 ok(!mh.includes('href="tel:')&&!mh.includes('mailto:')&&mh.includes('id="avaliacoes"')&&!mh.includes('class="gf"'),'Marisa: sem contactos, fotos nem avaliações ainda, nada vazio aparece');}
 r=await via('marisa.taskio.ch','/salao/caixa');{const mh=await r.text();ok(mh.includes('Entrada da Marisa')&&mh.includes('action="/salao/entrar"')&&!/task<b>io|#0f2e50/.test(mh),'Marisa: /salao/caixa sem sessão pede o código, com o logótipo dela (sem Taskio)')}
 r=await via('flaviapereira.taskio.ch','/salao');let h=await r.text();ok(h.includes('id="info"')&&h.includes('rel="manifest"')&&h.includes('id="inst"')&&!h.includes('v-avaliacoes')&&!/Marisa/.test(h),'app única: /salao da Flávia abre a página pública (instalável)');
 r=await via('flaviapereira.taskio.ch','/salao/caixa');h=await r.text();ok(h.includes('FP Aesthetic')&&h.includes('action="/salao/entrar"')&&!h.includes('id="fid"')&&!/Marisa|Microblading/.test(h),'caixa sem sessão: entrada discreta com o código (sem Face ID ainda)');
 r=await via('flaviapereira.taskio.ch','/salao/api');ok(r.status===401,'sem código nem Face ID, a API não responde');
 const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json();
 const st=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/office/state.json')).json();
 const mid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host==='marisa.taskio.ch'),fid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host==='flaviapereira.taskio.ch');
 ok(mid&&fid&&mid!==fid&&st.clients[fid]?.name==='Flávia Pereira Aesthetic'&&st.clients[fid].town==='Wetzikon','«Flávia Pereira Aesthetic» criada nos clientes e ligada a flaviapereira.taskio.ch');
 ok(cfg.seeded.includes('flavia-2026-12-07')&&cfg.seeded.includes('marisa-2026-12-07b'),'arranques marcados (não se repetem)');
 const office={Cookie:'CF_Authorization='+T.carlos};
 r=await fetch(B+'/salao?empresa='+mid,{headers:office});{const mh=await r.text();ok(mh.includes('id="v-avaliacoes"')&&mh.includes('Aspeto Marisa Kosmetikerin')&&mh.includes('<div id="ab"')&&mh.includes('id="mtema"')&&mh.includes('?v=marisa-app2')&&!/FP Aesthetic|Flávia|Microblading/.test(mh)&&mh.split('</script>').length===marisaAgora.split('</script>').length+6&&!mh.includes('id="tk"')&&!/task<b>io/.test(mh),'app da Marisa: a de antes (ouro clássico) mais «A minha página», sem o ecrã Taskio')}
 r=await fetch(B+'/salao?empresa='+fid,{headers:office});h=await r.text();
 ok(h.includes('g.fillText("Wetzikon – 079 817 99 53",W')&&!h.includes('Kalkbreitestrasse'),'recibo da Flávia: «Wetzikon – 079 817 99 53», sem rua');ok(h.includes('<title>FP Aesthetic</title>')&&h.includes('Microblading')&&h.includes('Aspeto FP Aesthetic'),'app da Flávia com nome, serviços e cores dela');
 ok(h.includes('id="v-avaliacoes"')&&h.includes('Bruno Miguel Rodrigues Peixoto')&&h.includes('href="#avaliacoes"'),'separador Avaliações com as 10 avaliações');
 ok(!/Marisa|Kalkbreite|8003 Z|Kosmetik und/.test(h),'nada da Marisa na app da Flávia');
 ok(h.split('</script>').length===marisaHTML.split('</script>').length+3,'mesmos scripts (mais avaliações e claro/escuro)');
ok(h.includes('id="tema"')&&h.includes('<style id="tcl"')&&h.includes('<style id="tes"')&&h.includes('"escuro":"#040301"')&&!marisaHTML.includes('id="tcl"'),'app da Flávia com claro/escuro; app da Marisa não mudou');
 r=await via('marisa.taskio.ch','/salao/marcar');{const mb=await r.text();ok(mb.includes('id="tema"')&&mb.includes('#f6f1e7')&&!mb.includes('__TEMA'),'marcação da Marisa: botão claro/escuro (claro Marfim)');ok(mb.includes('id="tbar"')&&mb.includes('function dias(){if(!info.dias.length)')&&!/FP Aesthetic|Flávia|id="abre"/.test(mb)&&mb.includes('Kosmetik by Marisa'),'marcação da Marisa: calendário novo, nada da Flávia')}
 r=await via('flaviapereira.taskio.ch','/salao/marcar');h=await r.text();ok(h.includes('<title>Marcar · FP Aesthetic</title>')&&!/Marisa|Kalkbreite|8003/.test(h),'marcação online da Flávia com o nome e o logótipo dela');
ok(!h.includes('data-t="fechado">Fechado')&&h.includes('data-t="fech"'),'domingo diz «Fechado» (não o aviso da marcação)');ok(h.includes('class="gal"')&&h.includes('/salao/fotos/t1842.jpg'),'mini site da Flávia com a galeria de trabalhos');
ok(h.includes('id="tema"')&&h.includes('"claro":"#ecdac7"')&&!h.includes('#f6f1e7')&&h.split('<style id="tcl"').length===2,'marcação da Flávia: claro/escuro com as cores dela');ok(h.includes('<style id="tes" media="not all">:root{color-scheme:dark;--ink:#efe6d8'),'marcação da Flávia: as cores do escuro dela estão ligadas');
 ok(h.includes('id="avaliacoes"')&&h.includes('class="avtop"')&&h.includes('Bruno Miguel Rodrigues Peixoto')&&h.includes('"m2026-11":"November 2026"'),'marcação online da Flávia com as avaliações (PT/DE)');
 ok(h.includes('id="info"')&&h.includes('class="mbar"')&&h.includes('tel:+41798179953')&&h.includes('tinfo:"Start"')&&!/salao\/api|v-movimentos|Caixa do sal/.test(h),'mini site: informação, botão Marcar, contactos, sem nada da parte interna');
 r=await via('flaviapereira.taskio.ch','/salao/marcar/api');let j=await r.json();const all=j.servicos.flatMap(g=>g[1]);
 ok(all.some(t=>t[0]==='Microblading'&&t[1]===220&&t[2]===120)&&!all.some(t=>t[0]==='Mini-facial')&&JSON.stringify(j.horario[1])==='[["08:30","12:00"]]'&&j.horario[0].length===0,'marcação da Flávia: serviços, durações e horário da Setmore');
 const d=j.dias[1];r=await via('flaviapereira.taskio.ch','/salao/marcar/api?dia='+d+'&servico='+encodeURIComponent('Lifting de pestanas'));j=await r.json();ok(Array.isArray(j.horas)&&j.horas.length>0,'horas livres para um tratamento dela');
 r=await via('marisa.taskio.ch','/salao/marcar/api');j=await r.json();ok(j.servicos.flatMap(g=>g[1]).some(t=>t[0]==='Mini-facial'),'marcação da Marisa com os serviços dela');
 const code=process.env.FLAVIA_CODIGO||(await (await fetch(B+'/escritorio/salao/api',{method:'POST',headers:{...office,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify({action:'code',company:fid})})).json()).code;
 if(code){{const FH='flaviapereira.taskio.ch',P='/salao/entrar',rp=await fetch(B+P,{method:'POST',redirect:'manual',body:'k='+code,headers:{...await sign('POST',FH,P),'Content-Type':'application/x-www-form-urlencoded',Origin:'https://'+FH}});
   ok(rp.status===303&&rp.headers.get('location')==='/salao/caixa'&&rp.headers.getSetCookie().length===2,'código escrito no formulário (POST) entra na caixa')}
  r=await via('flaviapereira.taskio.ch','/salao/entrar?k='+code);ok(r.status===303&&r.headers.get('location')==='/salao/caixa'&&r.headers.getSetCookie().length===2,'código da Flávia entra (vai para a caixa, com sessão)');
  const cks=r.headers.getSetCookie().map(x=>x.split(';')[0]),ck=cks.find(x=>x.startsWith('salao_k='));r=await via('flaviapereira.taskio.ch','/salao/caixa',{Cookie:ck});h=await r.text();ok(h.includes('Microblading')&&h.includes('id="fidbar"')&&h.includes('id="v-registar"'),'pelo endereço dela, /salao/caixa abre a caixa dela');
  {const f1=await via('flaviapereira.taskio.ch','/salao/fotos/t1842.jpg'),f2=await via('marisa.taskio.ch','/salao/fotos/t1842.jpg'),f3=await via('flaviapereira.taskio.ch','/salao/fotos/t9999.jpg');ok(f1.status===200&&f1.headers.get('content-type')==='image/jpeg'&&(await f1.arrayBuffer()).byteLength>20000&&f2.status!==200&&f3.status!==200,'fotos da Flávia só no endereço dela')}
  {// Fotos de trabalhos acrescentadas pela Flávia na caixa
   const jpg=fs.readFileSync(new URL('../../testes/salao/foto-teste.jpg',import.meta.url)),FH='flaviapereira.taskio.ch',P1='/salao/foto?id=fteste12345&legenda='+encodeURIComponent('Lifting <b>novo</b>');
   let q=await fetch(B+P1,{method:'POST',body:jpg,headers:{...await sign('POST',FH,P1),Cookie:ck,'Content-Type':'image/jpeg','X-RAV-Write':'1',Origin:'https://'+FH}});let jj=await q.json();
   ok(q.status===200&&jj.fotos?.fteste12345?.legenda==='Lifting bnovo/b','Flávia acrescenta uma foto (legenda limpa)');
   q=await via(FH,'/salao/marcar/fotos');jj=await q.json();ok(jj.fotos?.[0]?.id==='fteste12345','a foto aparece na lista pública');
   q=await via(FH,'/salao/fotos/fteste12345.jpg');ok(q.status===200&&(await q.arrayBuffer()).byteLength===jpg.length,'a foto é servida às clientes');
   q=await via('marisa.taskio.ch','/salao/fotos/fteste12345.jpg');ok(q.status===404,'a foto não aparece no endereço da Marisa');
   const P0='/salao/foto?id=fteste99999';q=await fetch(B+P0,{method:'POST',body:jpg,headers:{...await sign('POST',FH,P0),'Content-Type':'image/jpeg','X-RAV-Write':'1',Origin:'https://'+FH}});ok(q.status===401,'sem entrar não se acrescentam fotos');
   const P2='/salao/foto?id=fteste12345';q=await fetch(B+P2,{method:'DELETE',headers:{...await sign('DELETE',FH,P2),Cookie:ck,'X-RAV-Write':'1',Origin:'https://'+FH}});jj=await q.json();
   q=await via(FH,'/salao/fotos/fteste12345.jpg');ok(!jj.fotos?.fteste12345&&q.status===404,'a Flávia apaga a foto')
   if(process.env.SHOTS){const P3='/salao/foto?id=fdemo000001';await fetch(B+P3,{method:'POST',body:jpg,headers:{...await sign('POST',FH,P3),Cookie:ck,'Content-Type':'image/jpeg','X-RAV-Write':'1',Origin:'https://'+FH}})}}
  r=await via('marisa.taskio.ch','/salao/caixa');{const tx=await r.text();ok(!tx.includes('id="fidbar"'),'código da Flávia não abre a caixa da Marisa')};
  {// Avaliações novas: a cliente envia na marcação, a Flávia publica na app.
   const FH='flaviapereira.taskio.ch',post=async(path,body,extra={})=>fetch(B+path,{method:'POST',redirect:'manual',body:JSON.stringify(body),headers:{...await sign('POST',FH,path),'Content-Type':'application/json',Origin:'https://'+FH,...extra}});
   r=await post('/salao/marcar/avaliar',{estrelas:4,nome:'Joana Teste',texto:'Muito bom <b>atendimento</b>'});ok(r.status===200,'cliente envia uma avaliação');
   r=await post('/salao/marcar/avaliar',{estrelas:5,nome:'Lena Muster',texto:'Super, danke!'});
   r=await post('/salao/marcar/avaliar',{estrelas:9,nome:'X'});ok(r.status===400,'avaliação inválida recusada');
   r=await via(FH,'/salao/marcar/avaliar');ok((await r.json()).avaliacoes.length===0,'por publicar: ainda não aparece às clientes');
   r=await via(FH,'/salao/api',{Cookie:ck});let av=(await r.json()).avaliacoes;const ids=Object.keys(av);ok(ids.length===2&&Object.values(av).every(x=>x.estado==='nova'),'a Flávia vê as 2 novas na app');
   const jid=ids.find(i=>av[i].nome==='Lena Muster');r=await post('/salao/api',{col:'avaliacao',op:'pub',id:jid},{Cookie:ck,'X-RAV-Write':'1'});ok(r.status===200,'a Flávia publica uma');
   r=await via(FH,'/salao/marcar/avaliar');const pubs=(await r.json()).avaliacoes;ok(pubs.length===1&&pubs[0].nome==='Lena Muster'&&!('estado' in pubs[0]),'publicada aparece às clientes');
   // Entradas e despesas da Flávia vão para a Contabilidade Express dela no escritório (como na Marisa).
   r=await post('/salao/api',{col:'mov',op:'put',id:'testeflavia1',doc:{tipo:'in',valor:80,data:'2026-12-08',nota:'Lifting de pestanas',criado:new Date().toISOString(),metodo:'twint',rubrica:'serv'}},{Cookie:ck,'X-RAV-Write':'1'});ok(r.status===200,'Flávia regista uma entrada');
   await new Promise(r=>setTimeout(r,300));let led=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/express/'+fid+'/ledger.json')).json();
   ok(Object.values(led.projects||{}).some(x=>x.rows.some(y=>Math.abs(Math.abs(y.amount??y.valor??0)-80)<.01||JSON.stringify(y).includes('testeflavia1'))),'a entrada chega à Contabilidade Express da Flávia no escritório');
   r=await post('/salao/api',{col:'mov',op:'del',id:'testeflavia1'},{Cookie:ck,'X-RAV-Write':'1'});await new Promise(r=>setTimeout(r,300));led=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/express/'+fid+'/ledger.json')).json();
   ok(!JSON.stringify(led).includes('testeflavia1'),'apagada na app, sai da Express');
   r=await fetch(B+'/salao/marcar/avaliar',{method:'POST',body:'{}',headers:{...await sign('POST','marisa.taskio.ch','/salao/marcar/avaliar'),Origin:'https://marisa.taskio.ch'}});ok(r.status===400,'Marisa: avaliação vazia recusada')}
  r=await via('marisa.taskio.ch','/salao/entrar?k='+code);ok(r.status!==303,'o código da Flávia não entra na da Marisa');
  r=await via('flaviapereira.taskio.ch','/salao/manifest.webmanifest');const mf=await r.json();ok(mf.name==='FP Aesthetic'&&mf.icons[0].src.includes('v=flavia'),'ícone/manifest com o nome dela');
  {const png=async h=>Buffer.from(await (await via(h,'/salao/icon-180.png')).arrayBuffer()).toString('base64'),svg=async h=>(await via(h,'/salao/icon.svg')).text();
   const fp=await png('flaviapereira.taskio.ch'),mp=await png('marisa.taskio.ch');ok(fp!==mp&&mp!==lit('salonIconPng')&&fp!==lit('salonIconPng'),'ícones próprios: Flávia e Marisa diferentes (já não o «taskio»)');
   const fs2=await (await via('flaviapereira.taskio.ch','/salao/icon.svg')).headers.get('content-type');ok(fs2==='image/png','endereço antigo do ícone (icon.svg) dá o ícone dela')}
  {const png=async(h,p)=>{const r=await via(h,p);const b=Buffer.from(await r.arrayBuffer());return [r.headers.get('content-type'),b.readUInt32BE(16),b[25]]};
   const f=await png('flaviapereira.taskio.ch','/salao/icon-180.png'),m=await png('marisa.taskio.ch','/salao/icon-512.png');
   ok(f[0]==='image/png'&&f[1]===180&&f[2]===2&&m[0]==='image/png'&&m[1]===512&&m[2]===2,'ícones próprios: Flávia 180 e Marisa 512, PNG sem transparência')}
  r=await via('marisa.taskio.ch','/salao/manifest.webmanifest');{const mm=await r.json();ok(mm.name==='Marisa Kosmetikerin'&&mm.icons[0].src.includes('v=marisa-app2'),'manifest da Marisa: nome igual, ícone novo')}
  if(process.env.SHOTS){
   const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
   const b=await chromium.launch(),nc=b.newContext.bind(b);
   // A abertura e a saudação só aparecem no teste próprio (abertura:true); nos outros, contam como já vistas hoje.
   b.newContext=async(o={})=>{const {abertura,...r}=o,cx=await nc(r);if(!abertura)await cx.addInitScript(()=>{const d=new Date(),l=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');try{sessionStorage.setItem('abertura','sem');localStorage.setItem('ola',l)}catch(e){}});return cx};
   const c=await b.newContext({...devices['iPhone 13']}),p=await c.newPage();
   await c.route('https://flaviapereira.taskio.ch/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
    const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:rt.request().postDataBuffer(),headers:{...rt.request().headers(),...await sign(m,'flaviapereira.taskio.ch',path),Cookie:ck}});
    await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
   fs.mkdirSync(process.env.SHOTS,{recursive:true});
   for(const [n,hash] of [['registar','#registar'],['movimentos','#movimentos'],['agenda','#marcacoes'],['avaliacoes','#avaliacoes'],['site','__site'],['marcar-publica','__marcar'],['marcar-avaliar','__avaliar']]){await p.goto(hash.startsWith('__')?'https://flaviapereira.taskio.ch/salao'+(hash==='__marcar'?'#marcar':''):'https://flaviapereira.taskio.ch/salao/caixa'+hash);if(hash==='__avaliar'){await p.waitForTimeout(1500);await p.click('#avopen');await p.click('.avpick [data-n="5"]');await p.fill('#avnome','Maria');}await p.waitForTimeout(2600);await p.screenshot({path:process.env.SHOTS+'/flavia-'+n+'.png',fullPage:true})}
   for(const H of ['flaviapereira.taskio.ch','marisa.taskio.ch']){await c.route('https://'+H+'/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
     const res=await fetch(B+path,{method:m,redirect:'manual',headers:{...await sign(m,H,path)}});await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
    const p2=await c.newPage();await p2.goto('https://'+H+'/salao/marcar#marcar');await p2.waitForSelector('#lista .sv',{state:'attached'});if(!(await p2.isVisible('#lista .sv >> nth=2')))await p2.click('#lista .gpick [data-gp] >> nth=0');await p2.waitForTimeout(400);await p2.click('#lista .sv >> nth=2');await p2.waitForTimeout(1500);await p2.screenshot({path:process.env.SHOTS+'/dia-'+H.split('.')[0]+'.png',fullPage:true})}
   // Claro e escuro: a Flávia abre sempre em claro (09.12.2026), a Marisa segue o telemóvel; o botão ☀ troca e fica guardado
   for(const tema of ['claro','escuro']){const c3=await b.newContext({...devices['iPhone 13'],colorScheme:tema==='claro'?'light':'dark'});
    for(const H of ['flaviapereira.taskio.ch','marisa.taskio.ch'])await c3.route('https://'+H+'/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
     const res=await fetch(B+path,{method:m,redirect:'manual',headers:{...rt.request().headers(),...await sign(m,H,path),...(H.startsWith('flavia')?{Cookie:ck}:{})}});await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
    for(const [n,u] of [['app','https://flaviapereira.taskio.ch/salao/caixa#registar'],['dia','https://flaviapereira.taskio.ch/salao/marcar#marcar'],['marisa-dia','https://marisa.taskio.ch/salao/marcar#marcar'],['site','https://flaviapereira.taskio.ch/salao']]){
     const p3=await c3.newPage();await p3.goto(u);await p3.evaluate(()=>document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager'));await p3.waitForTimeout(600);await p3.evaluate(()=>document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager'));await p3.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth),null,{timeout:8000}).catch(()=>{});if(n.endsWith('dia')){await p3.waitForSelector('#lista .sv',{state:'attached'});if(!(await p3.isVisible('#lista .sv >> nth=2'))){await p3.click('#lista .gpick [data-gp] >> nth=0');await p3.waitForTimeout(400)}await p3.click('#lista .sv >> nth=2')}await p3.waitForTimeout(2200);
     const esp=n.startsWith('marisa')?tema:'claro';ok(await p3.evaluate(()=>document.documentElement.dataset.tema)===esp,tema+': '+n+(n.startsWith('marisa')?' segue o telemóvel':' abre em claro (Flávia, 09.12)'));if(n==='site'&&tema==='claro'){await p3.click('.lang [data-l=de]');await p3.waitForTimeout(400);const tx=await p3.evaluate(()=>document.body.innerText);await p3.evaluate(()=>{const g=document.querySelector('.cats');g&&g.scrollIntoView({block:'center'})});await p3.waitForTimeout(300);await p3.screenshot({path:process.env.SHOTS+'/de-inicio.png'});
     await p3.click('.cats .cat >> nth=0');await p3.waitForTimeout(800);const tx2=await p3.evaluate(()=>document.querySelector('#lista').innerText);await p3.screenshot({path:process.env.SHOTS+'/de-marcar.png'});
     await p3.click('#lista .sv >> nth=1');await p3.waitForTimeout(1200);const tx3=await p3.evaluate(()=>document.body.innerText);await p3.screenshot({path:process.env.SHOTS+'/de-dia.png'});
     
     const PT=/Sobrancelhas|Pestanas|Tratamentos|Maquilhagem|Corpo|Laser mulher|Limpeza|Marcar|Contactos|Horário|avaliaç|Início|Passo|Que tratamento/;ok(!PT.test(tx+tx2+tx3.replace(/[\s\S]*?(?=Passo|Schritt)/,'')),'DE: sem português na página e na marcação ('+((tx+tx2+tx3).match(PT)||[''])[0]+')');
     await p3.goto('https://flaviapereira.taskio.ch/salao');await p3.evaluate(()=>localStorage.removeItem('lang'));await p3.reload();await p3.waitForTimeout(800)}
    if(n==='site'){ok(!(await p3.evaluate(()=>document.querySelector('.mbar').classList.contains('vis'))),tema+': botão de baixo escondido no topo');await p3.evaluate(()=>scrollTo(0,900));await p3.waitForTimeout(500);ok(await p3.evaluate(()=>document.querySelector('.mbar').classList.contains('vis')),tema+': botão de baixo aparece depois de passar o grande');await p3.screenshot({path:process.env.SHOTS+'/tema-'+tema+'-pilula.png'});await p3.evaluate(()=>scrollTo(0,0));await p3.waitForTimeout(400);const L=await p3.$$eval('.cats .cat',x=>x.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]}));ok(L.length>1&&L.every(r=>r[0]===L[0][0]&&r[1]===L[0][1]),tema+': botões dos tratamentos todos do mesmo tamanho');await p3.evaluate(()=>document.querySelector('.cats').previousElementSibling.scrollIntoView({block:'start'}));await p3.waitForTimeout(300);await p3.screenshot({path:process.env.SHOTS+'/tema-'+tema+'-tratamentos.png'});await p3.evaluate(()=>document.querySelector('.gal').scrollIntoView({block:'start'}));await p3.waitForTimeout(400);await p3.screenshot({path:process.env.SHOTS+'/tema-'+tema+'-galeria.png'});await p3.evaluate(()=>scrollTo(0,0))}
     await p3.screenshot({path:process.env.SHOTS+'/tema-'+tema+'-'+n+'.png',fullPage:!n.endsWith('dia')});
     if(n==='site'){await p3.click('#tema');ok(await p3.evaluate(()=>document.documentElement.dataset.tema+localStorage.getItem('tema'))==='escuroescuro',tema+': o botão troca e guarda');}
     await p3.close()}
    await c3.close()}
   {// Abertura: sequência de imagens e vídeo (página pública e saudação da dona).
    const FH='flaviapereira.taskio.ch';fs.mkdirSync(process.env.SHOTS+'/video',{recursive:true});
    for(const tema of ['claro','escuro']){const c5=await b.newContext({...devices['iPhone 13'],colorScheme:tema==='claro'?'light':'dark',abertura:true,recordVideo:{dir:process.env.SHOTS+'/video',size:{width:390,height:844}}});
     await c5.route('https://'+FH+'/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
      const res=await fetch(B+path,{method:m,redirect:'manual',headers:{...rt.request().headers(),...await sign(m,FH,path)}});await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
     const p5=await c5.newPage();await p5.goto('https://'+FH+'/salao');await p5.waitForSelector('#abre.on',{timeout:5000}).catch(()=>{});
     ok(await p5.isVisible('#abre'),tema+': abertura aparece ao abrir a app');if(tema==='claro'){await p5.waitForTimeout(4500);for(let i=0;i<5;i++)await p5.click('header>svg');await p5.waitForTimeout(300);ok(!(await p5.isVisible('pre')),'sem caixa de diagnóstico: 5 toques no logótipo já não mostram nada (08.12, pedido do Carlos)');await p5.reload();await p5.waitForSelector('#abre.on',{timeout:5000}).catch(()=>{})}
     for(const t of [150,500,850,1200,1600,2100])await p5.screenshot({path:process.env.SHOTS+'/abre-'+tema+'-'+String(t).padStart(4,'0')+'.png',timeout:3000}).then(()=>p5.waitForTimeout(t===2100?0:[350,350,350,400,500][[150,500,850,1200,1600].indexOf(t)]));
     await p5.waitForTimeout(2800);ok(await p5.isHidden('#abre'),tema+': abertura sai sozinha');await p5.screenshot({path:process.env.SHOTS+'/abre-'+tema+'-fim.png'});
     await p5.reload();await p5.waitForTimeout(300);ok(await p5.isVisible('#abre'),tema+': abre outra vez ao reabrir a app (mesma sessão)');await p5.click('#abre');await p5.waitForTimeout(800);ok(await p5.isHidden('#abre'),tema+': tocar salta a abertura');
     await p5.evaluate(()=>{const v=(h)=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});document.dispatchEvent(new Event('visibilitychange'))};const n=Date.now;v(true);Date.now=()=>n()+20000;v(false);Date.now=n});await p5.waitForTimeout(300);ok(await p5.isVisible('#abre'),tema+': abre outra vez ao voltar do segundo plano (iPhone)');await p5.click('#abre');await p5.waitForTimeout(800);
     await p5.evaluate(()=>{const v=(h)=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});document.dispatchEvent(new Event('visibilitychange'))};v(true);v(false)});await p5.waitForTimeout(300);ok(await p5.isHidden('#abre'),tema+': uma saída curta (menos de 15 s) não repete');
     if(tema==='claro'){await c5.unroute('https://'+FH+'/**');await c5.route('https://'+FH+'/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
       const res=await fetch(B+path,{method:m,redirect:'manual',headers:{...rt.request().headers(),...await sign(m,FH,path),Cookie:ck}});await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
      await p5.goto('https://'+FH+'/salao/caixa');await p5.waitForSelector('#ola:not([hidden])',{timeout:6000}).catch(()=>{});await p5.waitForTimeout(1400);
      ok(/^(Bom dia|Boa tarde|Boa noite), Flávia$/.test(await p5.textContent('#ola .o1').catch(()=>'')),'caixa: saudação «Bom dia, Flávia» na primeira vez do dia');await p5.screenshot({path:process.env.SHOTS+'/ola.png'})}
     await p5.close();await c5.close()}}
   {// Face ID (autenticador virtual do Chromium): ativar na caixa, depois entrar com o dedo 2 s no logótipo.
    const c4=await b.newContext({...devices['iPhone 13']}),jar=new Map([[ck.split('=')[0],ck.split('=')[1]]]),FH='flaviapereira.taskio.ch';
    await c4.route('https://'+FH+'/**',async rt=>{const u=new URL(rt.request().url()),path=u.pathname+u.search,m=rt.request().method();
     const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:rt.request().postDataBuffer(),headers:{...rt.request().headers(),...await sign(m,FH,path),Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}});
          for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
     await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
    const p4=await c4.newPage(),cdp=await c4.newCDPSession(p4);await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
    await p4.goto('https://'+FH+'/salao/caixa#registar');await p4.waitForSelector('#fidbar:not([hidden])',{timeout:8000}).catch(()=>{});
    await p4.waitForTimeout(2200);ok(await p4.isVisible('#fidbar'),'caixa: convite «Entrar com Face ID» aparece');await p4.screenshot({path:process.env.SHOTS+'/face-convite.png'});
    await p4.click('#fidon');await p4.waitForTimeout(1500);ok(await p4.isHidden('#fidbar'),'Face ID ativado');
    r=await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json');const pk=(await r.json()).salons[fid].passkeys||[];ok(pk.length===1&&pk[0].jwk&&pk[0].alg===-7,'chave guardada (só a chave pública)');
    jar.delete('salao_s');await p4.goto('https://'+FH+'/salao/caixa');ok(await p4.isVisible('#fid')&&!(await p4.content()).includes('id="v-registar"'),'com Face ID ativo, só o código guardado já não abre a caixa');
    await p4.screenshot({path:process.env.SHOTS+'/face-entrada.png'});
    await p4.goto('https://'+FH+'/salao');await p4.waitForTimeout(800);await p4.click('#dona');await p4.waitForURL('**/salao/caixa',{timeout:8000}).catch(()=>{});await p4.waitForTimeout(1500);
    await p4.waitForTimeout(1500);ok(p4.url().endsWith('/salao/caixa')&&(await p4.content()).includes('id="v-registar"'),'roda dentada no canto → Face ID → caixa');
    await p4.screenshot({path:process.env.SHOTS+'/face-caixa.png'});
    {// Outro telemóvel (Face ID nunca ativado aqui): a roda dentada vai direto ao código, e o código escrito entra.
     jar.delete('salao_s');jar.delete('salao_k');await p4.evaluate(()=>localStorage.removeItem('fidok'));
     await p4.goto('https://'+FH+'/salao');await p4.waitForTimeout(800);await p4.click('#dona');await p4.waitForURL('**/salao/caixa',{timeout:5000}).catch(()=>{});await p4.waitForSelector('#k',{timeout:5000}).catch(()=>{});
     ok(await p4.isVisible('#k')&&await p4.isHidden('#fid'),'outro telemóvel: roda dentada → página do código (sem botão Face ID)');await p4.screenshot({path:process.env.SHOTS+'/outro-codigo.png'});
     await p4.fill('#k',code);const [pr]=await Promise.all([p4.waitForResponse(r=>r.url().endsWith('/salao/entrar')&&r.request().method()==='POST',{timeout:8000}),p4.click('form button')]);ok(pr.status()===303&&pr.headers()['location']==='/salao/caixa','outro telemóvel: código escrito aceite (303 para a caixa)');await p4.waitForTimeout(800);await p4.goto('https://'+FH+'/salao/caixa');await p4.waitForTimeout(1500);
     ok((await p4.content()).includes('id="v-registar"'),'outro telemóvel: código escrito entra na caixa');await p4.screenshot({path:process.env.SHOTS+'/outro-caixa.png'});await p4.evaluate(()=>localStorage.setItem('fidok','1'))}
    await p4.click('header .logo');await p4.waitForTimeout(1200);ok(p4.url().endsWith('/salao')&&await p4.isVisible('#info'),'logótipo na caixa volta à página pública');
    jar.delete('salao_s');await p4.goto('https://'+FH+'/salao/caixa');await p4.click('#fid');await p4.waitForURL('**/salao/caixa',{timeout:8000}).catch(()=>{});await p4.waitForTimeout(1500);
    ok((await p4.content()).includes('id="v-registar"'),'botão «Entrar com Face ID» da entrada discreta também entra');
    await c4.close()}
   await b.close()}
 }
}finally{srv.kill()}
