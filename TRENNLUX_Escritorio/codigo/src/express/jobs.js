const exQueuePrefix='express-work/v1/';
function exVisibleJob(j){
 if(!j)return null;
 const {token,lease,...publicJob}=j;return publicJob;
}
function exProgress(p){
 const files=Object.values(p.files),pages=files.reduce((sum,f)=>sum+Object.keys(f.pages).length,0);
 return {files:files.length,known:files.filter(f=>f.count).length,pages,total:files.reduce((sum,f)=>sum+f.count,0),rows:p.rows.length};
}
async function exQueueProject(bucket,prefix,company,p){
 if(['running','queued'].includes(p.job?.state))return;
 const id=crypto.randomUUID(),now=Date.now();
 const ticket={prefix,company,project:p.id,created:now};
 await bucket.put(exQueuePrefix+id,JSON.stringify(ticket),{onlyIf:{etagDoesNotMatch:'*'}});
 p.job={id,state:'queued',created:now,updated:now,failures:{},tries:{},phase:'Em fila para o servidor'};
}
async function exStoreEvidence(bucket,scope,pg){
 if(!pg.sample)return;
 const hash=await payrollDigest(pg.sample);
 await bucket.put(scope+'evidence/'+hash,pg.sample,{onlyIf:{etagDoesNotMatch:'*'}});pg.evidence=hash;delete pg.sample;
}
async function exRecoverStarted(bucket){
 const marker='express-worker-state/recovered-card-layout-v2';
 const previous=await bucket.get(marker);if(previous)return previous.json();
 let cursor,recovered=0;const repaired=[];
 do{
  const roots=await bucket.list({delimiter:'/',cursor});
  for(const prefix of roots.delimitedPrefixes||[]){
   if(!await bucket.head(prefix+'office/state.json'))continue;
   let next;
   do{
    const folders=await bucket.list({prefix:prefix+'express/',delimiter:'/',cursor:next});
    for(const folder of folders.delimitedPrefixes||[]){
     const company=folder.slice((prefix+'express/').length,-1);
     if(!payrollIdentifier(company))continue;
     const key=folder+'ledger.json',obj=await bucket.get(key);if(!obj)continue;
     const s=await obj.json();let modified=false;
     for(const p of Object.values(s.projects||{})){
      const names=Object.values(p.files).map(f=>f.name);
      if(!p.closed&&!p.archived&&!p.cardLayoutV2&&!['running','queued'].includes(p.job?.state)&&names.includes('report_20261130085327.pdf')&&names.some(n=>n.includes('0206000094443401M0000_Kontoauszug'))){
       await exLoadPeople(bucket,prefix,company,await payrollKnownCompany(bucket,prefix,company),s);
       if(s.trennlux){
        const original=await bucket.get(key);if(original?.etag!==obj.etag)return {recovered,retry:true};
        await bucket.put(folder+'backups/pre-card-layout-'+obj.etag+'.json',original.body,{onlyIf:{etagDoesNotMatch:'*'}});
        const before=exSummary(s,p),merged=exRepairCardRows(p);
        exCompanySchema(s);exLinkDocuments(s,p);exRefreshRows(s,p);exClassifyDocuments(s,p);
        const after=exSummary(s,p);p.cardLayoutV2={before:before.automatic,total:p.rows.length,automatic:after.automatic,pending:after.pending,merged,employees:s.people.length};
        repaired.push(p.cardLayoutV2);modified=true;
       }
       delete s.people;
      }
      if(p.closed||p.archived||p.job||!p.started||!Object.values(p.files).some(f=>!f.count||Object.keys(f.pages).length<f.count))continue;
      await exQueueProject(bucket,prefix,company,p);modified=true;recovered++;
     }
     if(modified&&!await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:obj.etag}}))return {recovered,retry:true};
    }
    next=folders.truncated?folders.cursor:null;
   }while(next);
  }
  cursor=roots.truncated?roots.cursor:null;
 }while(cursor);
 const report={recovered,repaired};await bucket.put(marker,JSON.stringify(report));return report;
}
async function exWorkRoute(req,env,path,ctx){
 const proof=req.headers.get('X-Express-Worker')||'';
 if(!env.EXPRESS_WORKER_HASH||proof.length!==64||await payrollDigest(proof)!==env.EXPRESS_WORKER_HASH)return json({},403);
 return exWorkOperation(req,env.BUCKET,path,ctx);
}
async function exWorkOperation(req,bucket,path,ctx){
 const parts=path.slice('/express-worker/'.length).split('/'),[action,id]=parts;
 try{
  if(action==='reconcile-register'&&req.method==='POST')return json(await exImportRegister(bucket,await req.json()));
  if(action==='recover'&&req.method==='POST')return json(await exRecoverStarted(bucket));
  if(action==='consumer'&&req.method==='GET')return new Response(expressConsumer,{headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
  if(action==='probe'&&payrollIdentifier(id)&&/^[a-f\d-]{36}$/.test(id)){
   // Synthetic verification uses a separate namespace, never a real company's ledger.
   const prefix='express-probe/'+id+'/',company='qa',endpoint=parts.slice(2).join('/');
   if(endpoint==='init'&&req.method==='POST'){
    await bucket.put(prefix+'office/state.json',JSON.stringify({clients:{qa:{name:'Trennlux GmbH'}}}),{onlyIf:{etagDoesNotMatch:'*'}});
    await bucket.put(prefix+'payroll/companies/qa/state.json','{}',{onlyIf:{etagDoesNotMatch:'*'}});return json({ready:true});
   }
   if(endpoint==='clear'&&req.method==='POST'){
    let cursor;do{const list=await bucket.list({prefix,cursor});if(list.objects.length)await bucket.delete(list.objects.map(o=>o.key));cursor=list.truncated?list.cursor:null}while(cursor);
    return json({cleared:true});
   }
   if(!/^(api|progress|file\/[a-zA-Z0-9-]+)$/.test(endpoint))return json({},404);
   return expressRoute(req,bucket,prefix,'/escritorio/express/'+company+'/'+endpoint,ctx);
  }
  if(action==='ready'&&req.method==='GET'){
   const url=new URL(req.url),list=await bucket.list({prefix:exQueuePrefix,limit:100,cursor:url.searchParams.get('cursor')||undefined});
   return json({ids:list.objects.map(o=>o.key.slice(exQueuePrefix.length)),cursor:list.truncated?list.cursor:null});
  }
  if(!payrollIdentifier(id))return json({},404);
  const ticketKey=exQueuePrefix+id,entry=await bucket.get(ticketKey);if(!entry)return json({state:'gone'});
  const t=await entry.json(),scope=t.prefix+'express/'+t.company+'/',key=scope+'ledger.json';
  const requestBody=req.method==='POST'?await req.json():{};
  for(let attempt=0;attempt<5;attempt++){
   const obj=await bucket.get(key),s=obj?await obj.json():null,p=s?.projects[t.project],j=p?.job,now=Date.now();
   if(!j||j.id!==id||p.closed||p.archived||['done','error','paused'].includes(j.state)){
    if(j?.id===id||now-t.created>300000)await bucket.delete(ticketKey);return json({state:'gone'});
   }
   const active=j.state==='running'&&j.lease>now;
   if(action==='claim'){
    exCheck(req.method==='POST','Método inválido.',405);
    if(active)return json({state:'busy'});
    if(j.state==='running'&&j.current){
     const f=j.current;j.tries[f]=(j.tries[f]||0)+1;
     if(j.tries[f]>=3)j.failures[f]='Leitura interrompida três vezes. Retoma para tentar este ficheiro.';
    }
    j.token=crypto.randomUUID();j.state='running';j.phase='A abrir os documentos no servidor';
   }else{
    exCheck(active&&req.headers.get('X-Express-Lease')===j.token,'A execução foi retomada por outro processo.',409);
   }
   if(action==='file'&&req.method==='GET'){
    const file=parts[2];exFile(p,file);
    const blob=await bucket.get(scope+p.id+'/files/'+file);exCheck(blob,'Original indisponível.',404);
    return new Response(blob.body,{headers:{'Cache-Control':'no-store','Content-Type':'application/octet-stream'}});
   }
   if(action==='candidates'&&req.method==='GET'){
    return json({names:[...new Set(p.rows.map(r=>exPublicMerchant(s,r)).filter(Boolean))].filter(n=>!s.external?.[exNorm(n)]||now-s.external[exNorm(n)].at>30*86400000).slice(0,40)});
   }
   exCheck(req.method==='POST','Método inválido.',405);
   const b=requestBody;
   if(['begin','pages','failure'].includes(action)){
    const f=exFile(p,b.file);j.current=f.id;
    if(action==='begin'){exChange(s,p,{action:'count',file:f.id,count:b.count});j.phase='A ler '+f.name}
    if(action==='failure'){
     j.tries[f.id]=(j.tries[f.id]||0)+1;
     if(j.tries[f.id]>=3)j.failures[f.id]=exText(b.error,300)||'Falha de leitura.';
     j.current=null;j.phase='A recuperar uma falha de leitura';
    }
    if(action==='pages'){
     exCheck(Array.isArray(b.pages)&&b.pages.length>0&&b.pages.length<=12,'Lote de páginas inválido.');
     await exLoadPeople(bucket,t.prefix,t.company,await payrollKnownCompany(bucket,t.prefix,t.company),s);
     for(const pg of b.pages){
      if(f.pages[pg.number])continue;
      exCheck(Array.isArray(pg.words)&&pg.words.length<=35000,'Página demasiado extensa.');
      const lines=exLayout(pg.words);
      const looksLikeReceipt=pg.number===1&&f.count===1&&exStandaloneDocument(lines);
      if(looksLikeReceipt&&!Object.keys(f.pages).length)f.kind='support';
      const data=f.kind==='support'?exSupportPage(lines,p.year,pg.ocr,pg.confidence):exReadPage(lines,p.year,{ocr:pg.ocr,confidence:pg.confidence,currency:p.currency});
      exChange(s,p,{action:'page',...data,page:pg.number,file:f.id});
      await exStoreEvidence(bucket,scope,f.pages[pg.number]);
     }
     j.tries[f.id]=0;j.phase=f.name+' · '+Object.keys(f.pages).length+' / '+f.count+' páginas guardadas';
    }
   }else if(action==='release'){
    j.state='queued';j.phase='Em fila para OCR e conferência no servidor';delete j.token;delete j.lease;delete j.current;
   }else if(action==='complete'){
    const missing=Object.values(p.files).filter(f=>!j.failures[f.id]&&(!f.count||Object.keys(f.pages).length!==f.count));
    if(missing.length){j.state='queued';j.phase='A aguardar nova tentativa'}
    else{
     await exLoadPeople(bucket,t.prefix,t.company,await payrollKnownCompany(bucket,t.prefix,t.company),s);
     s.external??={};
     const allowed=new Set(p.rows.map(r=>exPublicMerchant(s,r)).filter(Boolean));
     for(const e of (Array.isArray(b.external)?b.external:[]).slice(0,40)){
      if(allowed.has(e.name)&&/^Q[1-9]\d{0,12}$/.test(e.qid)&&exText(e.description,200))s.external[exNorm(e.name)]={at:now,qid:e.qid,description:exText(e.description,200)};
     }
     exLinkDocuments(s,p);exRefreshRows(s,p);exClassifyDocuments(s,p);
     for(const r of p.rows){const entity=s.external[exNorm(exPublicMerchant(s,r))];if(entity)r.external={qid:entity.qid,description:entity.description};else delete r.external}
     j.state=Object.keys(j.failures).length?'error':'done';j.phase=j.state==='error'?'Concluída com erros de leitura':'Análise concluída';j.finished=now;
    }
    delete j.token;delete j.lease;delete j.current;
   }else if(action!=='claim')return json({},404);
   if(j.state==='running')j.lease=now+180000;
   j.updated=now;delete s.people;
   const saved=await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:obj.etag}});if(!saved)continue;
   if(['done','error'].includes(j.state))await bucket.delete(ticketKey);
   if(action==='claim')return json({state:'claimed',lease:j.token,files:Object.values(p.files).filter(f=>!j.failures[f.id]&&(!f.count||Object.keys(f.pages).length!==f.count)).map(f=>({id:f.id,name:f.name,kind:f.kind,count:f.count,done:Object.keys(f.pages).map(Number)}))});
   return json({state:j.state,progress:exProgress(p)});
  }
  return json({error:'O projeto está a ser atualizado. Repete a operação.'},409);
 }catch(e){return json({error:e.expressStatus||e.payrollStatus?e.message:'Falha no processamento da fila.'},e.expressStatus||e.payrollStatus||500)}
}

async function exLookupPublicNames(names){
 const found=[];
 for(let start=0;start<Math.min(names.length,12);start+=4){
  await Promise.all(names.slice(start,start+4).map(async name=>{
   const query=new URLSearchParams({action:'wbsearchentities',format:'json',language:'de',uselang:'de',limit:'4',search:name});
   try{
    const resp=await fetch('https://www.wikidata.org/w/api.php?'+query,{redirect:'error',signal:AbortSignal.timeout(2200),headers:{'User-Agent':'Trennlux-Escritorio/1.0'}});
    if(!resp.ok)return;
    const hits=(await resp.json()).search?.filter(e=>e.description&&[e.label,e.match?.text,...(e.aliases||[])].some(label=>label&&exNorm(label)===exNorm(name)));
    if(hits?.length===1)found.push({name,qid:hits[0].id,description:hits[0].description});
   }catch{}
  }));
 }
 return found;
}
// The start request schedules a bounded first pass immediately. The durable
// queue remains authoritative if the isolate stops or OCR is required.
async function exImmediateRead(bucket,scope,p,id){
 let token;
 const local=async (action,body)=>{
  const path='/express-worker/'+action+'/'+id;
  const req=new Request('https://express.internal'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Express-Lease':token||''},body:JSON.stringify(body)});
  const res=await exWorkOperation(req,bucket,path);if(!res.ok)throw Error('Fila indisponível.');return res.json();
 };
 try{
  const claim=await local('claim',{});if(claim.state!=='claimed')return;
  token=claim.lease;const deadline=Date.now()+18000;
  let left=false;
  for(const f of claim.files){
   if(!/\.pdf$/i.test(f.name)||Date.now()>deadline){left=true;continue}
   const blob=await bucket.get(scope+p.id+'/files/'+f.id);
   if(!blob||blob.size>12*1024*1024){left=true;continue}
   let pdf;
   try{
    pdf=await exOpenNative(new Uint8Array(await blob.arrayBuffer()));
    await local('begin',{file:f.id,count:pdf.count});
    const done=new Set(f.done);let batch=[];
    for(let n=1;n<=pdf.count;n++){
     if(done.has(n))continue;
     if(Date.now()>deadline){left=true;break}
     const words=await pdf.read(n);
     const lines=exLayout(words),read=f.kind==='support'?exSupportPage(lines,p.year,false,100):exReadPage(lines,p.year,{currency:p.currency});
     const usable=words.length>=4&&(f.kind==='support'?read.document.cents:read.rows.length&&read.rows.every(r=>r.date&&r.cents&&r.direction)&&!read.issue);
     if(!usable||words.length>35000){left=true;continue}
     batch.push({number:n,words,ocr:false,confidence:100});
     if(batch.length===6){await local('pages',{file:f.id,pages:batch});batch=[]}
    }
    if(batch.length)await local('pages',{file:f.id,pages:batch});
   }catch{left=true}finally{if(pdf)await pdf.close()}
  }
  let external=[];
  if(!left){
   const path='/express-worker/candidates/'+id;
   const res=await exWorkOperation(new Request('https://express.internal'+path,{headers:{'X-Express-Lease':token}}),bucket,path);
   if(res.ok){const {names}=await res.json();if(names.length&&Date.now()<deadline)external=await exLookupPublicNames(names)}
  }
  await local(left?'release':'complete',{external});
 }catch{
  if(token)try{await local('release',{})}catch{}
 }
}
