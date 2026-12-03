// TRENNLUX · exportação completa dos dados do escritório (só leitura).
// Corre no navegador, na página do escritório com a sessão iniciada, e
// descarrega um ZIP com: estado do escritório, clientes RAV, ficheiros,
// fotografias, ordenados com anexos e Contabilidade Express com extratos.
// Usa apenas pedidos GET já existentes; não altera nem envia nada.
(async()=>{
 if(!/\/escritorio/.test(location.pathname)){alert('Abre primeiro o TRENNLUX Escritório e volta a carregar em «Exportar TRENNLUX».');return}
 const box=document.createElement('div');
 box.style.cssText='position:fixed;z-index:99999;right:20px;bottom:20px;width:360px;padding:16px 18px;border-radius:14px;background:#231f19;color:#f1e9dc;font:14px/1.45 system-ui;box-shadow:0 20px 60px rgba(0,0,0,.45);border:1px solid rgba(236,195,67,.3)';
 box.innerHTML='<b style="color:#ecc343">Exportar TRENNLUX</b><div id="tx-st" style="margin-top:6px">A preparar…</div><div style="margin-top:10px;height:6px;border-radius:3px;background:#3a2f1c"><div id="tx-bar" style="height:6px;width:0;border-radius:3px;background:#ecc343"></div></div>';
 document.body.append(box);
 const st=t=>box.querySelector('#tx-st').textContent=t,bar=p=>box.querySelector('#tx-bar').style.width=Math.round(p*100)+'%';
 const entries=[],errors=[],enc=new TextEncoder();
 const add=(name,data)=>entries.push({name,data:typeof data==='string'?enc.encode(data):data});
 const get=async(path,kind='json')=>{
  for(let attempt=0;attempt<3;attempt++){
   try{const r=await fetch(path,{cache:'no-store',credentials:'same-origin'});
    if(r.status===404)return null;
    if(!r.ok)throw Error('HTTP '+r.status);
    return kind==='json'?await r.json():new Uint8Array(await r.arrayBuffer());
   }catch(e){if(attempt===2){errors.push({path,error:String(e.message||e)});return null}await new Promise(r=>setTimeout(r,800*(attempt+1)))}
  }
 };
 const json=(name,v)=>add(name,JSON.stringify(v,null,1));
 const safe=id=>typeof id==='string'&&/^[\w.-]{1,200}$/.test(id);

 st('Escritório e clientes…');
 const office=await get('/escritorio/api');if(!office){st('Sem acesso ao escritório. Confirma que tens a sessão iniciada.');return}
 json('office/api.json',office);
 const clients=await get('/api/clients');if(clients)json('clients/clients.json',clients);

 // Identificadores de ficheiros referidos nos clientes e no escritório.
 const fileIds=new Set(),photos=new Set();
 const walk=v=>{
  if(Array.isArray(v)){v.forEach(walk);return}
  if(!v||typeof v!=='object')return;
  for(const [k,x] of Object.entries(v)){
   if(['file','adFile','proof'].includes(k)){if(safe(x))fileIds.add(x);else if(x&&safe(x.id))fileIds.add(x.id)}
   if(k==='photoProposal'&&typeof x==='string'){const m=x.match(/^\/escritorio\/fotografia\/([a-f0-9]{64})$/);if(m)photos.add(m[1])}
   if(k==='photo'&&typeof x==='string'){const m=x.match(/\/escritorio\/fotografia\/([a-f0-9]{64})/);if(m)photos.add(m[1])}
   walk(x);
  }
 };
 walk(office);walk(clients);

 st('Lista de empresas…');
 const directory=await get('/escritorio/payroll');
 if(directory)json('payroll/directory.json',directory);
 const companies=[...new Set([...(directory?.companyIds||[]),...(directory?.inactiveCompanyIds||[])])].filter(safe);

 // Fila de transferências (calculada antes para mostrar o progresso).
 const tasks=[];
 for(const id of fileIds)tasks.push({label:'Ficheiro',path:'/api/files/'+encodeURIComponent(id),name:'files/'+id});
 for(const h of photos)tasks.push({label:'Fotografia',path:'/escritorio/fotografia/'+h,name:'office/photos/'+h});
 let done=0;
 const run=async list=>{
  let i=0;const worker=async()=>{while(i<list.length){const t=list[i++];const data=await get(t.path,'bin');if(data)add(t.name,data);done++;st(t.label+' · '+done+' transferidos');}};
  await Promise.all([worker(),worker(),worker()]);
 };

 for(const [n,c] of companies.entries()){
  st('Empresa '+(n+1)+' de '+companies.length+'…');bar(n/companies.length*0.5);
  const pay=await get('/escritorio/payroll/'+c);
  if(pay){json('payroll/'+c+'/state.json',pay);
   for(const a of pay.state?.attachments||[])if(safe(a.id))tasks.push({label:'Anexo de ordenados',path:'/escritorio/payroll/'+c+'/files/'+a.id,name:'payroll/'+c+'/files/'+a.id});
  }
  const ex=await get('/escritorio/express/'+c+'/api');
  if(ex){json('express/'+c+'/api.json',ex);
   for(const summary of ex.projects||[]){
    if(!safe(summary.id))continue;
    const pr=await get('/escritorio/express/'+c+'/api?project='+encodeURIComponent(summary.id));if(!pr?.project)continue;
    json('express/'+c+'/projects/'+summary.id+'.json',pr);
    for(const [fid,f] of Object.entries(pr.project.files||{})){
     if(!safe(fid))continue;
     tasks.push({label:'Extrato',path:'/escritorio/express/'+c+'/file/'+fid+'?project='+encodeURIComponent(summary.id),name:'express/'+c+'/'+summary.id+'/files/'+fid});
     for(const [pg,page] of Object.entries(f.pages||{}))if(page?.evidence&&safe(page.evidence))
      tasks.push({label:'Texto lido',path:'/escritorio/express/'+c+'/evidence/'+fid+'?project='+encodeURIComponent(summary.id)+'&page='+encodeURIComponent(pg),name:'express/'+c+'/evidence/'+page.evidence+'.json'});
    }
   }
  }
 }
 const total=tasks.length;
 const tick=setInterval(()=>bar(0.5+done/Math.max(total,1)*0.45),300);
 await run(tasks);clearInterval(tick);

 json('manifest.json',{tool:'TRENNLUX exportação v1',origin:location.origin,date:new Date().toISOString(),
  counts:{companies:companies.length,files:fileIds.size,photos:photos.size,transfers:total,entries:entries.length},errors});

 // ZIP sem compressão (os PDF e imagens já vêm comprimidos).
 st('A criar o ficheiro ZIP…');bar(0.97);
 const crcTable=new Uint32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0});
 const crc32=d=>{let c=~0;for(let i=0;i<d.length;i++)c=crcTable[(c^d[i])&255]^(c>>>8);return ~c>>>0};
 const parts=[],central=[];let offset=0;
 const now=new Date(),dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),dosDate=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 for(const e of entries){
  const name=enc.encode('TRENNLUX-dados/'+e.name),crc=crc32(e.data),size=e.data.length;
  const h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,dosTime,true);h.setUint16(12,dosDate,true);
  h.setUint32(14,crc,true);h.setUint32(18,size,true);h.setUint32(22,size,true);h.setUint16(26,name.length,true);
  parts.push(h,name,e.data);
  const c=new DataView(new ArrayBuffer(46));
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(12,dosTime,true);c.setUint16(14,dosDate,true);
  c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
  central.push(c,name);offset+=30+name.length+size;
 }
 const cdSize=central.reduce((n,p)=>n+p.byteLength,0),end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);end.setUint32(12,cdSize,true);end.setUint32(16,offset,true);
 const blob=new Blob([...parts,...central,end],{type:'application/zip'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='TRENNLUX-dados-'+now.toISOString().slice(0,10)+'.zip';document.body.append(a);a.click();
 bar(1);st('Concluído: '+entries.length+' elementos'+(errors.length?' · '+errors.length+' falhas (ver manifest.json)':'')+'. Guarda o ZIP num local seguro.');
 setTimeout(()=>box.remove(),60000);
})();
