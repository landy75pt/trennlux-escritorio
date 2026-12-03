const freshOffice=()=>({clients:{},visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:''});
function officeClientName(name){
 const forms={gmbh:'GmbH',ag:'AG',sarl:'Sàrl','sàrl':'Sàrl',sa:'SA',ltd:'Ltd',llc:'LLC'};
 const business=/(?:^|\s)(?:GmbH|AG|S[àa]rl|SA|Ltd|LLC)\.?$/i.test(name);
 return name.replace(/\p{L}[\p{L}\p{M}]*/gu,word=>{
  const lower=word.toLocaleLowerCase('pt-PT');
  if(business)return forms[lower]||word;
  if(word!==lower&&word!==word.toLocaleUpperCase('pt-PT'))return word;
  return lower.charAt(0).toLocaleUpperCase('pt-PT')+lower.slice(1);
 });
}
function officeText(value,max=500){return String(value??'').trim().slice(0,max)}
function officeAssert(condition,msg){if(!condition)throw new Error(msg)}
function officeTimerGuard(t,b){
 const guarded=['timerId','timerStart','client'].some(k=>Object.hasOwn(b,k));
 officeAssert(!guarded||t,'O atendimento mudou. Atualiza o contador antes de continuar.');
 if(!t)return;
 officeAssert((b.timerId===undefined||b.timerId===t.id)&&(b.timerStart===undefined||b.timerStart===t.start)&&(b.client===undefined||b.client===t.client),'O atendimento mudou. Atualiza o contador antes de continuar.');
}
function officeTimerReplay(s,b){
 if(!b.requestId)return false;
 if(b.action==='start'){
  const previous=s.timer?.requestId===b.requestId?s.timer:s.visits.find(v=>v.startRequestId===b.requestId);
  if(!previous)return false;
  officeAssert(previous.client===b.client,'Este início de atendimento pertence a outro cliente.');
  return true;
 }
 if(b.action!=='stop')return false;
 const v=s.visits.find(v=>v.requestId===b.requestId);
 if(!v)return false;
 officeTimerGuard({id:v.timerId,start:v.start,client:v.client},b);return true;
}
function nameOfficeDocuments(state, rav) {
 const profiles = new Map(rav.map(c => [c.id, c]));
 for (const [id, c] of Object.entries(state.clients)) {
  profiles.set(id, {...profiles.get(id), ...c});
 }
 let changed = false;
 for (const doc of state.documents) {
  const profile = doc.client && profiles.get(doc.client);
  if (!profile?.name) {
   const extension = doc.name.match(/\.[a-z0-9]{1,12}$/i)?.[0] || '';
   const descriptiveName = doc.documentTitle ? doc.documentTitle + extension : undefined;
   if (doc.archiveName !== descriptiveName) {
    if (descriptiveName) doc.archiveName = descriptiveName;
    else delete doc.archiveName;
    changed = true;
   }
   continue;
  }
  if (doc.sequenceClient !== doc.client || !doc.archiveSequence) {
   const counters = state.documentCounters ||= {};
   doc.archiveSequence = counters[doc.client] = (counters[doc.client] || 0) + 1;
   doc.sequenceClient = doc.client;
   changed = true;
  }
  const extension = doc.name.match(/\.[a-z0-9]{1,12}$/i)?.[0] || '';
  const clean = value => String(value || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim();
  const prefix = clean(profile.redeNo);
  const clientName = clean(profile.name).slice(0,130);
  const serial = String(doc.archiveSequence).padStart(3, '0');
  const type = doc.documentTitle || [
   [/\b(?:rechnung|fatura|factura|invoice)\b/i, 'Fatura'],
   [/\b(?:kontoauszug|extrato bancário)\b/i, 'Extrato bancário'],
   [/\b(?:lohnabrechnung|folha de salário)\b/i, 'Folha de salário'],
   [/\b(?:lohnausweis)\b/i, 'Lohnausweis']
  ].find(([pattern]) => pattern.test(doc.name.replace(/_/g, ' ')))?.[1];
  const label = (prefix ? prefix + ' ' : '') + '(' + serial + ') - ' + clientName + (type ? ' - ' + type : '') + extension;
  if (doc.archiveName !== label) {
   doc.archiveName = label;
   changed = true;
  }
 }
 return changed;
}
function officeSnapshot(s,rv,revision){
 const rav=rv.map(c=>({id:c.id,name:officeClientName(c.name),active:c.active,profile:Object.fromEntries(['dob','street','postcode','town','phone','phone2','email','ahv'].map(f=>[f,c.profile?.[f]||''])),apps:(c.apps||[]).map(a=>({date:a.sentDate||a.date,company:a.company,job:a.job,sent:!!(a.sentDate||a.proof),ready:scheduledMailReady(a)})),docs:(c.docs||[]).map(d=>({name:d.file?.name||d.name,id:d.file?.id})).filter(d=>d.id)}));
 return {state:s,rav,rev:revision};
}
function officeChange(s,b,rav,now){
 const stamp=new Date(now).toISOString(),id=crypto.randomUUID(),client=b.client;
 const known=k=>Object.hasOwn(s.clients,k)||rav.some(x=>x.id===k);
 const requireClient=()=>officeAssert(idOK(client)&&known(client),'Escolhe um cliente.');
 const text=(key,max)=>officeText(b[key],max);
 const positive=(n,max)=>Number.isFinite(n)&&n>0&&n<=max;
 let affected=client||'';
 switch(b.action){
 case 'rede':importRede(s,b.rows,rav);break;
 case 'client':{
  if(client)requireClient();
  const k=client||id;officeAssert(text('name',150),'Indica o nome.');
  const fields=['name','dob','street','postcode','town','phone','mobile','redeNo','title','email','ahv','nationality','language','observations'];
  s.clients[k]={...s.clients[k],...Object.fromEntries(fields.map(f=>[f,text(f,1000)])),name:officeClientName(text('name',1000)),id:k};affected=k;break}
 case 'reset':{
  officeTimerGuard(s.timer,b);
  if(s.timer){affected=s.timer.client;s.timer={...s.timer,start:now,since:s.timer.since===null?null:now,ms:0}}
  s.counterCleared=true;break}
 case 'fixed':{
  requireClient();const cents=b.cents,advance=b.advance;
  officeAssert(Number.isSafeInteger(cents)&&cents>=2500&&Number.isSafeInteger(advance)&&advance>=0&&advance<=cents&&text('description',500),'Indica o serviço, um preço de pelo menos CHF 25 e um adiantamento entre zero e o preço.');
  officeAssert(!advance||text('method',60),'Indica o meio de pagamento.');
  const rv=rav.find(r=>r.id===client),c={...rv?.profile,name:rv?.name && officeClientName(rv.name),...s.clients[client]};
  s.visits.push({id,number:s.visits.length+1,client,kind:'fixed',date:stamp,description:text('description',500),cents,issuer:s.issuer,address:s.address,billName:c.name,billAddress:[c.street,c.postcode,c.town].filter(Boolean).join(' ')});
  if(advance)s.payments.push({id:crypto.randomUUID(),number:s.payments.length+1,visit:id,client,date:stamp,cents:advance,method:text('method',60),advance:advance<cents});
  break}
 case 'start':requireClient();officeAssert(!s.timer,'Já existe um atendimento em curso.');
  s.timer={id,client,start:now,since:now,ms:0,rate:s.rate,description:text('description',500)||'Atendimento de escritório',requestId:b.requestId||undefined};break;
 case 'pause':case 'resume':case 'stop':{
  const t=s.timer;officeAssert(t,'O contador está parado.');officeTimerGuard(t,b);affected=t.client;
  if(b.action==='resume'){officeAssert(t.since===null,'O contador já está a contar.');t.since=now;break}
  if(b.action==='pause')officeAssert(t.since!==null,'O contador já está em pausa.');
  if(t.since!==null)t.ms+=Math.max(0,now-t.since);t.since=null;
  if(b.action==='stop'){s.counterCleared=false;const rv=rav.find(r=>r.id===t.client),c={...rv?.profile,name:rv?.name && officeClientName(rv.name),...s.clients[t.client]};s.visits.push({billName:c.name,billAddress:[c.street,c.postcode,c.town].filter(Boolean).join(" "),id,number:s.visits.length+1,client:t.client,date:stamp,start:t.start,ms:t.ms,rate:t.rate,cents:Math.max(2500,Math.round(t.ms*t.rate/36000)),description:text('description',500)||t.description||'Atendimento de escritório',issuer:s.issuer,address:s.address,timerId:t.id,startRequestId:t.requestId,requestId:b.requestId||undefined});s.timer=null}break}
 case 'visitMaterials':
 case 'finishReceipt':{
  const visit=s.visits.find(v=>v.id===b.visit && v.kind!=='fixed');
  officeAssert(visit,'Atendimento desconhecido.');
  if(visit.receiptId)break;
  affected=visit.client;
  const payments=s.payments.filter(p=>p.visit===visit.id);
  if(b.envelopes!==undefined||b.letters!==undefined){
   const {envelopes,letters}=b;
   officeAssert([envelopes,letters].every(n=>Number.isSafeInteger(n)&&n>=0),'Indica quantidades inteiras a partir de zero.');
   const timeCents=visit.timeCents??visit.cents;
   const cents=timeCents+350*envelopes+500*letters;
   officeAssert(Number.isSafeInteger(cents)&&cents>=payments.reduce((n,p)=>n+p.cents,0),'Total inválido.');
   Object.assign(visit,{envelopes,letters,timeCents,cents});
  }
  if(b.action==='visitMaterials')break;
  const balance=visit.cents-payments.reduce((total,p)=>total+p.cents,0);
  if(balance>0){
   s.payments.push({id,number:s.payments.length+1,client:visit.client,visit:visit.id,date:stamp,cents:balance,method:''});
   visit.receiptId=id;
  }else{visit.receiptId=payments.at(-1).id}
  if(!s.timer&&s.visits.findLast(v=>v.kind!=='fixed')===visit)s.counterCleared=true;
  break}
 case 'pay':{
  const v=s.visits.find(x=>x.id===b.visit);officeAssert(v,'Atendimento desconhecido.');affected=v.client;
  const due=v.cents-s.payments.filter(x=>x.visit===v.id).reduce((n,x)=>n+x.cents,0);
  officeAssert(Number.isSafeInteger(b.cents)&&positive(b.cents,due),'Verifica o valor em aberto.');
  s.payments.push({id,number:s.payments.length+1,visit:v.id,client:v.client,date:stamp,cents:b.cents,method:text('method',60)});break}
 case 'note':requireClient();officeAssert(['Correspondência','Relatório','Nota'].includes(b.kind)&&text('body',12000),'Preenche o registo.');
  s.notes.push({id,client,date:stamp,kind:b.kind,body:text('body',12000)});break;
 case 'settings':officeAssert(positive(b.rate,10000)&&text('issuer',200),'Verifica o tarifário e o emitente.');s.rate=b.rate;s.issuer=text('issuer',200);s.address=text('address',500);break;
 case 'attachment':{
  requireClient();officeAssert(idOK(b.file)&&b.name,'Anexo inválido.');
  s.documents.push({id,client,date:stamp,file:b.file,name:text('name',255),confidence:'green',relativePath:''});break}
 case 'describeArchive':{
  officeAssert(Array.isArray(b.documents) && b.documents.length <= 1000, 'Lote de documentos inválido.');
  const docs = new Map(s.documents.map(d => [d.id, d]));
  for (const item of b.documents) {
   const doc = docs.get(item.id);
   officeAssert(doc && doc.name === item.originalName, 'O documento original mudou.');
   if (doc.client) continue;
   const title = item.title;
   officeAssert(typeof title === 'string' && title === title.trim() && title.length > 0 &&
    title.length <= 150 && !/[\\/:*?"<>|\x00-\x1f]/.test(title), 'Nome de documento inválido.');
   doc.documentTitle = title;
  }
  break}
 case 'identifyArchive':{
  officeAssert(Array.isArray(b.documents)&&b.documents.length<=1000,'Lote inválido.');
  const docs=new Map(s.documents.map(d=>[d.id,d]));
  for(const item of b.documents){
   const d=docs.get(item.id),c=s.clients[item.clientId];
   officeAssert(d&&c&&c.redeNo===item.redeNo&&c.name===item.clientName,'A ficha ou o documento mudou. Volta a conferir a lista.');
   if(d.client)continue;
   d.suggested=c.id;
   if(item.confidence==='green'){d.client=c.id;d.confidence='green'}
   else d.confidence='yellow';
  }
  break}
 case 'archive':{
  officeAssert(b.schema==='trennlux.arquivo.v1'&&Array.isArray(b.documents)&&b.documents.length<=10000,'Formato de arquivo inválido.');
  const seen=new Set(s.documents.map(d=>d.id));
  for(const d of b.documents){
   officeAssert(/^[a-f0-9]{64}$/.test(d.id)&&typeof d.name==='string','Documento inválido.');if(seen.has(d.id))continue;
   const matched=known(d.clientId),proposal=d.photoProposal;
   officeAssert(!proposal||(/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(proposal)&&proposal.length<350000),'Fotografia inválida.');
   s.documents.push({id:d.id,name:officeText(d.name),relativePath:officeText(d.relativePath,1000),client:matched&&d.confidence==='green'?d.clientId:null,suggested:matched?d.clientId:known(d.suggestedClientId)?d.suggestedClientId:null,confidence:['green','yellow','red'].includes(d.confidence)?d.confidence:'red',photoProposal:proposal||null,date:stamp});seen.add(d.id)
  }break}
 case 'unassign':{
  requireClient();const d=s.documents.find(d=>d.id===b.document);
  officeAssert(d&&d.client===client,'A associação do documento mudou.');
  d.client=null;d.suggested=null;d.confidence='red';break}
 case 'assign':case 'photo':{
  requireClient();const d=s.documents.find(d=>d.id===b.document);officeAssert(d,'Documento desconhecido.');
  if(b.action==='assign'){d.client=client;d.confidence='green'}
  else{officeAssert(d.client===client&&d.photoProposal,'Confirma primeiro o documento e a fotografia.');s.clients[client]={...s.clients[client],id:client,photo:d.photoProposal}}
  break}
 default:throw Error('Operação desconhecida.')
 }
 s.audit.push({date:stamp,action:b.action,client:affected});return s;
}
async function copyScannerFile(bucket,prefix,body){
 const {code,fileId,id,size}=body;
 if(!/^[A-Za-z0-9]{8,120}$/.test(code)||!Number.isSafeInteger(fileId)||fileId<1||
    !/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(size)||size<0||size>48*1024*1024)
  return json({error:'Referência do scanner inválida.'},422);
 const key=prefix+'files/'+id;
 if(await bucket.head(key))return json({ok:true});
 const res=await fetch('https://eapi.pcloud.com/getpubzip?'+new URLSearchParams({code,fileids:String(fileId)}),{redirect:'error'});
 if(!res.ok||!res.headers.get('Content-Type')?.includes('zip')||Number(res.headers.get('Content-Length'))>size+65536)return json({error:'O pCloud não disponibilizou o original.'},502);
 const data=await res.arrayBuffer();
 if(data.byteLength<30||data.byteLength>size+65536)return json({error:'Resposta inesperada do pCloud.'},502);
 const header=new DataView(data),offset=30+header.getUint16(26,true)+header.getUint16(28,true);
 if(header.getUint32(0,true)!==0x04034b50||header.getUint16(8,true)!==0||offset+size>data.byteLength)return json({error:'Formato do arquivo inesperado.'},502);
 const bytes=new Uint8Array(data,offset,size);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(bytes.byteLength!==size||hash!==id)return json({error:'O conteúdo do ficheiro mudou no pCloud.'},422);
 await bucket.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
 return json({ok:true})
}
async function officeRoute(req,bucket,prefix,path,ctx){
 if(path.startsWith('/escritorio/express/'))return expressRoute(req,bucket,prefix,path,ctx);
 if(path==='/escritorio/payroll'||path.startsWith('/escritorio/payroll/'))return payrollRoute(req,bucket,prefix,path);
 if(path.startsWith('/escritorio/payroll-export/'))return payrollCostsExport(req,bucket,prefix,path);
 if(path==='/escritorio/taskio'||path.startsWith('/escritorio/taskio/'))return payrollTaskioRoute(req,bucket,prefix,path);
 if(path==='/escritorio/form11.pdf'&&req.method==='GET')return new Response(Uint8Array.from(atob(payrollForm11),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/pdf','Cache-Control':'private, max-age=86400'}});
 const original=path.match(/^\/escritorio\/original\/([a-f0-9]{64})\/([^/]+)$/);
 if(req.method==='GET'&&original){
  const stateObject=await bucket.get(prefix+'office/state.json');
  const item=stateObject&&(await stateObject.json()).documents.find(d=>d.id===original[1]);
  if(!item?.pcloudZip||item.name!==decodeURIComponent(original[2]))return json({},404);
  const url=new URL(item.pcloudZip);
  if(url.origin!=='https://eapi.pcloud.com'||url.pathname!=='/getpubzip')return json({},404);
  const upstream=await fetch(url,{redirect:'error'});
  if(!upstream.ok||Number(upstream.headers.get('Content-Length'))>48*1024*1024)return json({},502);
  const zip=await upstream.blob();if(zip.size>48*1024*1024)return json({},413);
  const members=[...(await readOfficeZip(zip))].filter(([name])=>!name.endsWith('/'));
  const entry=members.find(([name])=>name.split('/').at(-1)===item.name)||(members.length===1&&members[0]);
  if(!entry)return json({},404);
  const body=await entry[1]();
  return new Response(body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(item.archiveName||item.name),'X-Content-Type-Options':'nosniff','Cache-Control':'private,no-store'}});
 }
 if(req.method==='GET'&&path==='/escritorio/heic-1.6.7.js')return new Response(heicSource,{headers:{'Content-Type':'application/javascript','Cache-Control':'private,max-age=86400'}});
 if(req.method==='GET'&&path==='/escritorio/sheetjs.js')return new Response(sheetjsSource,{headers:{'Content-Type':'application/javascript','Cache-Control':'private,max-age=86400'}});
 const page=content=>new Response(content,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
 if(req.method==='GET'&&path==='/escritorio')return page(officeHTML);
 if(req.method==='GET'&&path==='/escritorio/impostos')return page(taxHTML);
 if(req.method==='GET'&&path==='/escritorio/arquivo.zip')return new Response(Uint8Array.from(atob(archiveZip),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="TRENNLUX-Arquivo.zip"'}});
 const photo=path.match(/^\/escritorio\/fotografia\/([a-f0-9]{64})$/);
 if(photo&&req.method==='GET'){
  const file=await bucket.get(prefix+'office/photos/'+photo[1]);return file?new Response(file.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}}):json({},404);
 }
 if(path==='/escritorio/scanner/file'&&req.method==='POST')return copyScannerFile(bucket,prefix,await req.json());
 if(path!=='/escritorio/api')return json({},404);
 const key=prefix+'office/state.json',obj=await bucket.get(key),old=obj?await obj.text():null;
 const s=old?JSON.parse(old):freshOffice(),rv=await records(bucket,prefix);
 let revision=obj?.etag||'';
 const releaseRows=s.redeSummary&&!s.redeSummary.version;
 if(releaseRows)releaseRedeRows(s);
 let namesChanged=false;
 for(const c of Object.values(s.clients)){
  if(typeof c.name!=='string')continue;
  const name=officeClientName(c.name);
  if(name!==c.name){c.name=name;namesChanged=true}
 }
 const documentNamesChanged=nameOfficeDocuments(s,rv);
 if(releaseRows||namesChanged||documentNamesChanged){
  await bucket.put(prefix+'office/backups/'+revision+'.json',old,{onlyIf:{etagDoesNotMatch:'*'}});
  const migrated=await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:revision}});
  if(!migrated)return json({error:'Atualiza a lista de clientes.'},409);
  revision=migrated.etag;
 }
 if(req.method==='GET')return json(officeSnapshot(s,rv,revision));
 if(req.method!=='POST')return json({},405);
 if(Number(req.headers.get('content-length'))>16000000)return json({},413);
 const b=await req.json();
 if(b.requestId!==undefined&&(typeof b.requestId!=='string'||!b.requestId.length||b.requestId.length>128))return json({error:'Referência da operação inválida.'},422);
 try{if(officeTimerReplay(s,b))return json({ok:true,...officeSnapshot(s,rv,revision)})}catch(e){return json({error:e.message},422)}
 if(revision!==b.rev||revision!==(obj?.etag||''))return json({error:'Os dados foram alterados noutro dispositivo. Atualiza e tenta novamente.'},409);
 if(b.action==='attachment'&&(!idOK(b.file)||!await bucket.head(prefix+'files/'+b.file)))return json({error:'Ficheiro não encontrado.'},422);
 try{officeChange(s,b,rv,Date.now())}catch(e){return json({error:e.message},422)}
 if(b.action==='archive'&&(b.scanner||b.sourceCode)){
  for(const incoming of b.documents){
   if(b.scanner&&!await bucket.head(prefix+'files/'+incoming.id))return json({error:'Falta o original no arquivo.'},422);
   const d=s.documents.find(x=>x.id===incoming.id);
   if(b.scanner)d.file=incoming.id;
   if(b.sourceCode&&/^[A-Za-z0-9]{8,120}$/.test(b.sourceCode)&&Number.isSafeInteger(incoming.fileId)&&incoming.fileId>0){
    d.pcloudZip='https://eapi.pcloud.com/getpubzip?'+new URLSearchParams({code:b.sourceCode,fileids:String(incoming.fileId)});
   }
   if(d.client&&incoming.redeNo&&String(s.clients[d.client]?.redeNo)!==String(incoming.redeNo)){
    d.client=null;d.confidence='yellow';d.suggested=null;
   }
  }
 }
 if(b.action==='archive')for(const d of s.documents){
  if(!d.photoProposal?.startsWith('data:image/jpeg;base64,'))continue;
  const bytes=Uint8Array.from(atob(d.photoProposal.split(',')[1]),c=>c.charCodeAt(0));
  if(bytes[0]!==255||bytes[1]!==216)return json({error:'JPEG inválido.'},422);
  await bucket.put(prefix+'office/photos/'+d.id,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
  d.photoProposal='/escritorio/fotografia/'+d.id;
 }
 nameOfficeDocuments(s,rv);
 if(obj)await bucket.put(prefix+'office/backups/'+obj.etag+'.json',old,{onlyIf:{etagDoesNotMatch:'*'}});
 const ok=await bucket.put(key,JSON.stringify(s),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}});
 if(ok)return json({ok:true,...officeSnapshot(s,rv,ok.etag)});
 if(['start','stop'].includes(b.action)&&b.requestId){
  const current=await bucket.get(key);
  if(current){const latest=JSON.parse(await current.text());
   try{if(officeTimerReplay(latest,b))return json({ok:true,...officeSnapshot(latest,rv,current.etag)})}catch(e){return json({error:e.message},422)}
  }
 }
 return json({error:'Alteração simultânea. Atualiza e tenta novamente.'},409);
}
