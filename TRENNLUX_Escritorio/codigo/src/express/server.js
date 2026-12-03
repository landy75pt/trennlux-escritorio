function exCheck(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{expressStatus:status})}
function exText(v,max){return typeof v==='string'?v.trim().slice(0,max):''}
function exFile(p,id){const f=p.files[id];exCheck(payrollIdentifier(id)&&Object.hasOwn(p.files,id),'Extrato desconhecido.',404);return f}
function exAccount(s,code){exCheck(exCode(code)&&s.accounts[code],'Conta desconhecida. Escolhe uma conta do plano.')}
function exValidateRow(r,year,strict){
 exCheck(!r.date||exValidDate(r.date),'Data inválida.');
 exCheck(r.cents==null||exAmount(r.cents)&&r.cents>0,'Indica um montante positivo.');
 exCheck(['','in','out'].includes(r.direction),'Sentido inválido.');
 if(strict)exCheck(r.date&&r.description&&r.cents&&r.direction,'Confirma a data, descrição, montante e sentido.');
}
function exRemember(s,r){
 exHistoryCache.delete(s);
 for(const p of Object.values(s.projects))if(!p.closed&&!p.archived){exRefreshRows(s,p);exClassifyDocuments(s,p)}
}
function exMapAccounts(s,accounts,mapping){
 exCheck(Array.isArray(accounts)&&accounts.length&&accounts.length<=20000,'Não foram encontradas contas no ficheiro.');
 const targets=new Map();
 for(const a of accounts){
  exCheck(exCode(a.code)&&exText(a.label,180),'Conta inválida no ficheiro.');
  exCheck(!targets.has(a.code),'O ficheiro contém números de conta repetidos.');targets.set(a.code,exText(a.label,180));
 }
 exCheck(mapping&&typeof mapping==='object'&&!Array.isArray(mapping),'Confirma o mapeamento de contas.');
 for(const [from,to] of Object.entries(mapping))exCheck(exCode(from)&&s.accounts[from]?.provisional&&targets.has(to),'Mapeamento inválido.');
 for(const code of targets.keys())if(s.accounts[code]?.provisional)exCheck(Object.hasOwn(mapping,code),'Confirma o destino da conta provisória '+code+'.');
 const lookup=n=>mapping[n]||n;
 for(const p of Object.values(s.projects))for(const r of p.rows){
  if(r.soll&&r.haben&&r.soll!==r.haben)exCheck(lookup(r.soll)!==lookup(r.haben),'O mapeamento tornaria Soll e Haben iguais num movimento.');
 }
 const roleValues=Object.values(s.roles).map(lookup);
 exCheck(new Set(roleValues).size===roleValues.length,'O mapeamento junta contas com funções diferentes.');
 for(const p of Object.values(s.projects))for(const r of p.rows){r.soll=lookup(r.soll);r.haben=lookup(r.haben)}
 for(const p of Object.values(s.projects))for(const k of ['closedBank','closedOwner','bankAccount'])if(p[k])p[k]=lookup(p[k]);
 for(const proj of Object.values(s.projects))for(const f of Object.values(proj.files))for(const pg of Object.values(f.pages))if(pg.document?.account)pg.document.account=lookup(pg.document.account);
 for(const rule of Object.values(s.rules)){rule.soll=lookup(rule.soll);rule.haben=lookup(rule.haben)}
 for(const role of Object.keys(s.roles))s.roles[role]=lookup(s.roles[role]);
 for(const old of Object.keys(mapping))delete s.accounts[old];
 for(const [code,label] of targets)s.accounts[code]={label,provisional:false};
 for(const p of Object.values(s.projects))if(p.closed)p.closed=exSummary(s,p).provisional.length?'concluído com provisórias':'concluído';
}
function exBounds(p){
 // Only infer a project boundary when every attachment has a comparable dated range.
 const files=Object.values(p.files).filter(f=>f.kind!=='support'),ranges=files.map(f=>{
  const pages=Object.entries(f.pages).sort(([a],[b])=>Number(a)-Number(b)).map(([,pg])=>pg);
  const dates=p.rows.filter(r=>r.file===f.id&&r.date).map(r=>r.date).sort();
  return {complete:f.count&&pages.length===f.count,from:dates.at(0),to:dates.at(-1),
   opening:pages.find(pg=>pg.opening!=null)?.opening,closing:pages.findLast(pg=>pg.closing!=null)?.closing};
 });
 if(!ranges.length||ranges.some(x=>!x.complete||(!x.from&&ranges.length>1)))return;
 const first=[...ranges].sort((a,b)=>(a.from||'').localeCompare(b.from||''))[0];
 const last=[...ranges].sort((a,b)=>(b.to||'').localeCompare(a.to||''))[0];
 if(!p.manualOpening)p.opening=first.opening??null;
 if(!p.manualClosing)p.closing=last.closing??null;
}
function exRepairCardRows(p){
 const byPage=new Map();
 for(const r of p.rows){
  const key=r.file+'/'+r.page;
  if(!byPage.has(key))byPage.set(key,[]);
  byPage.get(key).push(r);
 }
 const redundant=new Set();
 for(const rows of byPage.values()){
  rows.sort((a,b)=>a.order-b.order);
  for(let i=1;i<rows.length;i++){
   const head=rows[i-1],detail=rows[i];
   if(head.manual||detail.manual||head.keep||detail.keep||head.excluded||detail.excluded||head.cents||!detail.cents||!exValidDate(head.date)||!exValidDate(detail.date))continue;
   if(detail.order!==head.order+1||detail.date>head.date||!/^debitkarte (zahlung verkaufspunkt|bargeldbezug)$/i.test(head.description.trim())||!/^\d{1,2}:\d{2}\s/.test(detail.description))continue;
   detail.cardDate=detail.date;detail.date=head.date;detail.description=head.description+' '+detail.description;redundant.add(head.id);
  }
 }
 if(redundant.size)p.rows=p.rows.filter(r=>!redundant.has(r.id));
 return redundant.size;
}
function exChange(s,p,b){
 const action=b.action;
 if(action==='new'){
  const name=exText(b.name,140),bank=exText(b.bank,120),year=Number(b.year),currency=exText(b.currency,3).toUpperCase();
  exCheck(name&&bank&&Number.isInteger(year)&&year>=1900&&year<=2199&&/^[A-Z]{3}$/.test(currency),'Preenche o nome, banco, ano e moeda.');
  exCheck(!Object.values(s.projects).some(x=>exNameKey(x.name)===exNameKey(name)),'Já existe um projeto com esse nome nesta empresa.',409);
  if(b.bankAccount)exAccount(s,b.bankAccount);
  const id=crypto.randomUUID();s.projects[id]={id,name,bank,bankAccount:b.bankAccount||'',year,currency,rows:[],files:{},opening:null,closing:null,created:new Date().toISOString()};return id;
 }
 if(action==='account'){
  const {code}=b,label=exText(b.label,180);exCheck(exCode(code)&&label,'Indica o número e a designação da conta.');
  exCheck(b.edit?!!s.accounts[code]:!s.accounts[code],b.edit?'Conta desconhecida.':'O número já existe no plano.');
  s.accounts[code]={label,provisional:b.provisional===true};
  for(const project of Object.values(s.projects))if(project.closed)project.closed=exSummary(s,project).provisional.length?'concluído com provisórias':'concluído';
  return;
 }
 if(action==='roles'){
  for(const k of Object.keys(exRoles))exAccount(s,b.roles?.[k]);
  exCheck(new Set(Object.keys(exRoles).map(k=>b.roles[k])).size===Object.keys(exRoles).length,'Escolhe uma conta distinta para cada função.');
  s.roles=Object.fromEntries(Object.keys(exRoles).map(k=>[k,b.roles[k]]));s.ownerNames=exText(b.ownerNames,500);
  for(const proj of Object.values(s.projects))if(!proj.closed&&!proj.archived)for(const r of proj.rows)if(!r.manual)Object.assign(r,exSuggest(s,r,proj));
  return;
 }
 if(action==='import'){exMapAccounts(s,b.accounts,b.mapping);return}
 exCheck(p,'Projeto desconhecido.',404);
 if(action==='archive'){p.archived=!p.archived;if(p.archived&&p.job)p.job.state='paused';return}
 exCheck(!p.archived,'Restaura o projeto arquivado para o editar.');
 if(action==='reopen'){p.closed=null;p.closedBank=null;p.closedOwner=null;return}
 exCheck(!p.closed,'Reabre o projeto para o editar.');
 if(action==='attach'){
  if(!p.files[b.file])p.files[b.file]={id:b.file,name:exText(b.name,200),kind:b.kind==='support'?'support':'statement',pages:{},count:0};
  if(b.kind!=='support'){if(!p.manualOpening)p.opening=null;if(!p.manualClosing)p.closing=null;}
  return;
 }
 if(action==='start'){exCheck(Object.keys(p.files).length,'Anexa um extrato.');p.started=true;return}
 if(action==='count'){
  const f=exFile(p,b.file);exCheck(Number.isInteger(b.count)&&b.count>=1&&b.count<=30000,'Número de páginas inválido.');
  exCheck(!f.count||f.count===b.count,'O número de páginas mudou.');f.count=b.count;return;
 }
 if(action==='page'){
  const f=exFile(p,b.file);exCheck(p.started&&Number.isInteger(b.page)&&b.page>=1&&b.page<=f.count,'Página inválida.');
  if(f.pages[b.page])return;
  exCheck(Array.isArray(b.rows)&&b.rows.length<=5000,'Leitura da página inválida.');
  const page=f.pages[b.page]={issue:exText(b.issue,1500),opening:exAmount(b.opening)?b.opening:null,closing:exAmount(b.closing)?b.closing:null,ocr:b.ocr===true,checked:false,sample:exText(b.sample,12000)};
  for(const [order,x] of b.rows.entries()){
   const r={id:crypto.randomUUID(),date:exText(x.date,10),description:exText(x.description,900),reference:exText(x.reference,250),direction:exText(x.direction,3),cents:x.cents??null,review:exText(x.review,220),file:f.id,page:b.page,order};
   exValidateRow(r,p.year,false);Object.assign(r,exSuggest(s,r,p));p.rows.push(r);
  }
  if(f.kind==='support'&&b.document)page.document=b.document;
  if(f.kind!=='support'&&!b.rows.length&&!page.issue)page.issue='Conferir página sem movimentos.';
  if(Object.keys(f.pages).length===f.count)exBounds(p);return;
 }
 if(action==='bounds'){
  for(const [key,flag] of [['opening','manualOpening'],['closing','manualClosing']]){
   exCheck(b[key]===null||exAmount(b[key]),'Saldo inválido.');p[key]=b[key];p[flag]=b[key]!==null;
  }p.emptyConfirmed=b.emptyConfirmed===true;return;
 }
 if(action==='checked'){
  const pg=exFile(p,b.file).pages[b.page];exCheck(pg,'Página desconhecida.');pg.checked=true;return;
 }
 if(action==='row'||action==='manual'){
  let r;
  if(action==='manual'){const f=exFile(p,b.file);exCheck(f.pages[b.page],'Seleciona uma página já lida.');r={id:crypto.randomUUID(),file:f.id,page:b.page,order:p.rows.length,manual:true};p.rows.push(r)}
  else r=p.rows.find(x=>x.id===b.row);
  exCheck(r,'Movimento desconhecido.');
  const changedSignature=['date','direction','cents'].some(k=>Object.hasOwn(b,k)&&r[k]!==b[k]);
  if(changedSignature)r.keep=false;
  for(const [k,max] of [['date',10],['description',900],['reference',250],['direction',3],['soll',12],['haben',12]])if(Object.hasOwn(b,k))r[k]=exText(b[k],max);
  if(Object.hasOwn(b,'cents'))r.cents=b.cents;
  if(Object.hasOwn(b,'excluded'))r.excluded=b.excluded===true;
  if(typeof b.keep==='boolean')r.keep=b.keep;
  for(const n of [r.soll,r.haben])if(n)exAccount(s,n);
  exValidateRow(r,p.year,b.confirm===true);
  const bankSideValid=(r.direction==='in'?r.soll:r.haben)===exBank(s,p);
  if(b.confirm){exCheck(bankSideValid,'Confirma a posição da conta bancária no lançamento.');exAccount(s,r.soll);exAccount(s,r.haben);exCheck(r.soll!==r.haben,'Soll e Haben devem ser diferentes.');r.review='';r.classificationReview='';r.manual=true;r.reason='Confirmado manualmente';exRemember(s,r)}
  else if(Object.hasOwn(b,'soll')||Object.hasOwn(b,'haben')){r.manual=true;r.classificationReview='';r.classificationReview='Confirma a correção para a memorizar.';r.reason='Editado'}
  return;
 }
 if(action==='bulk'){
  exCheck(Array.isArray(b.rows)&&b.rows.length&&b.rows.length<=5000&&['in','out'].includes(b.direction),'Seleciona os movimentos da mesma direção.');
  exAccount(s,b.account);exCheck(b.account!==exBank(s,p),'Escolhe a conta de contrapartida.');
  const selected=new Set(b.rows),rows=p.rows.filter(r=>selected.has(r.id));
  exCheck(rows.length===selected.size,'Movimento desconhecido.');
  for(const r of rows){
   exCheck(!r.excluded&&r.direction===b.direction,'Confere os movimentos selecionados.');exValidateRow(r,p.year,true);
   r.soll=r.direction==='out'?b.account:exBank(s,p);r.haben=r.direction==='out'?exBank(s,p):b.account;
   r.manual=true;r.review='';r.classificationReview='';r.reason='Confirmado manualmente';
  }
  exRemember(s,rows[0]);return;
 }
 if(action==='documentClass'){
  const d=exFile(p,b.file).pages[b.page]?.document;exCheck(d,'Documento desconhecido.');exAccount(s,b.account);
  exCheck(b.account!==exBank(s,p),'Seleciona a conta de contrapartida do documento.');d.account=b.account;d.confirmed=true;d.basis='Confirmado manualmente';
  for(const project of Object.values(s.projects))if(!project.closed&&!project.archived)exClassifyDocuments(s,project);return;
 }
 if(action==='reclassify'){exCheck(p.rows.length||Object.keys(p.files).length,'Anexa um extrato ou comprovativo.');p.started=true;exRepairCardRows(p);exLinkDocuments(s,p);exRefreshRows(s,p);exClassifyDocuments(s,p);return}
 if(action==='finish'){
  const sum=exSummary(s,p);exCheck(!sum.issues.length,sum.issues.join(' '));
  exCheck(!sum.provisional.length||b.acceptProvisional===true,'Confirma as contas provisórias utilizadas.');
  p.closedBank=exBank(s,p);p.closedOwner=exOwner(s,p);p.closed=sum.provisional.length?'concluído com provisórias':'concluído';p.closedAt=new Date().toISOString();return;
 }
 exCheck(false,'Operação desconhecida.');
}
function exIsPage(path){return /^\/escritorio\/express\/[a-zA-Z0-9-]{1,80}$/.test(path)}
async function expressRoute(req,bucket,prefix,path,ctx){
 const parts=path.slice('/escritorio/express/'.length).split('/'),[company,operation,fileId]=parts;
 const assetHeaders=type=>({'Content-Type':type,'Cache-Control':'private,max-age=86400','X-Content-Type-Options':'nosniff'});
 if(company==='assets'&&parts.length===2&&req.method==='GET'){
  if(Object.hasOwn(expressScripts,operation))return new Response(expressScripts[operation],{headers:{...assetHeaders('application/javascript;charset=utf-8'),'Cache-Control':'private,no-cache'}});
  if(!Object.hasOwn(expressAssets,operation))return json({},404);
  const type=operation.endsWith('.wasm')?'application/wasm':operation.endsWith('.traineddata')?'application/octet-stream':'application/javascript';
  const bytes=Uint8Array.from(atob(expressAssets[operation]),ch=>ch.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),{headers:assetHeaders(type)});
 }
 try{
  exCheck(payrollIdentifier(company),'Empresa desconhecida.',404);
  const identity=await payrollKnownCompany(bucket,prefix,company);
  exCheck(await bucket.head(prefix+'payroll/companies/'+company+'/state.json'),'A empresa não está na Contabilidade.',404);
  if(parts.length===1&&req.method==='GET')return new Response(expressPage,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store','Referrer-Policy':'same-origin'}});
  const scope=prefix+'express/'+company+'/',key=scope+'ledger.json';
  if(operation==='progress'&&req.method==='GET'){
   const head=await bucket.head(key),since=new URL(req.url).searchParams.get('since');
   if(head&&head.etag===since)return json({rev:since,changed:false});
  }
  const obj=await bucket.get(key),rev=obj?.etag||'',s=obj?await obj.json():exNewCompany();
  exCompanySchema(s);
  const project=new URL(req.url).searchParams.get('project')||'';
  let p=Object.hasOwn(s.projects,project)?s.projects[project]:null;
  if(project)exCheck(p,'Projeto desconhecido.',404);
  if(operation==='progress'&&req.method==='GET'&&p){
   return json({rev,job:exVisibleJob(p.job),progress:exProgress(p)});
  }
  if(operation==='file'&&parts.length===3){
   exCheck(p&&payrollIdentifier(fileId),'Extrato desconhecido.',404);
   const blobKey=scope+p.id+'/files/'+fileId;
   if(req.method==='PUT'){
    exCheck(!p.closed&&!p.archived,'O projeto está fechado.');
    const known=req.headers.get('Content-Length'),length=Number(known||req.headers.get('X-File-Size'));
    exCheck(Number.isSafeInteger(length)&&length>0&&length<=96*1024*1024,'Cada ficheiro deve ter até 96 MB.',413);
    if(await bucket.head(blobKey))return json({stored:true});
    let body=req.body,transfer;
    if(!known){
     if(typeof FixedLengthStream==='function'){const fixed=new FixedLengthStream(length);transfer=body.pipeTo(fixed.writable);body=fixed.readable}
     else{body=await payrollBytes(req,length);exCheck(body.length===length,'O envio ficou incompleto.')}
    }
    const [output]=await Promise.all([bucket.put(blobKey,body,{onlyIf:{etagDoesNotMatch:'*'}}),transfer]);
    return json({stored:!!output||!!await bucket.head(blobKey)});
   }
   exCheck(req.method==='GET','Método inválido.',405);
   const f=exFile(p,fileId),blob=await bucket.get(blobKey);exCheck(blob,'Original indisponível.',404);
   const inline=new URL(req.url).searchParams.has('preview'),ext=f.name.split('.').at(-1).toLowerCase();
   const type=inline&&({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',bmp:'image/bmp'})[ext];
   return new Response(blob.body,{headers:{'Content-Type':type||'application/octet-stream','Content-Disposition':(type?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(f.name),'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(parts.length===3&&operation==='evidence'&&req.method==='GET'){
   exCheck(p,'Projeto desconhecido.',404);
   const pg=exFile(p,fileId).pages[new URL(req.url).searchParams.get('page')];
   exCheck(pg,'Página desconhecida.',404);
   const item=pg.evidence?await bucket.get(scope+'evidence/'+pg.evidence):null;
   return json({text:item?await item.text():pg.sample||''});
  }
  exCheck(parts.length===2&&operation==='api','Página desconhecida.',404);
  let revision=rev;
  if(req.method==='POST'){
   const b=JSON.parse(new TextDecoder().decode(await payrollBytes(req,8*1024*1024)));
   exCheck(b.rev===rev,'Houve alterações noutro separador. A versão atual foi carregada. Repete a alteração.',409);
   if(b.action==='attach')exCheck(p&&payrollIdentifier(b.file)&&exText(b.name,200)&&await bucket.head(scope+p.id+'/files/'+b.file),'Falta o original do extrato.');
   await exLoadPeople(bucket,prefix,company,identity,s);
   const id=exChange(s,p,b);if(id)p=s.projects[id];
   if(['start','reclassify'].includes(b.action))await exQueueProject(bucket,prefix,company,p);
   if(b.action==='page'){
    if(p.job?.state==='queued'&&Object.values(p.files).every(f=>f.count&&Object.keys(f.pages).length===f.count)){p.job.state='done';p.job.phase='Análise concluída'}
    const pg=p.files[b.file].pages[b.page];
    if(pg.sample){const hash=await payrollDigest(pg.sample);await bucket.put(scope+'evidence/'+hash,pg.sample,{onlyIf:{etagDoesNotMatch:'*'}});pg.evidence=hash;delete pg.sample}
   }
   delete s.people;
   const saved=await bucket.put(key,JSON.stringify(s),{onlyIf:obj?{etagMatches:rev}:{etagDoesNotMatch:'*'}});
   exCheck(saved,'Houve alterações simultâneas. Atualiza e volta a tentar.',409);revision=saved.etag;
   if(ctx?.waitUntil&&['start','reclassify'].includes(b.action)&&p.job.state==='queued')ctx.waitUntil(exImmediateRead(bucket,scope,p,p.job.id));
   if(b.incremental&&['count','page'].includes(b.action)){
    const f=p.files[b.file];
    return json({rev:revision,file:f.id,count:f.count,page:b.page||null,pageState:b.page?f.pages[b.page]:null,opening:p.opening,closing:p.closing});
   }
  }else exCheck(req.method==='GET','Método inválido.',405);
  return json({company:identity.name,accounts:s.accounts,roles:s.roles,ownerNames:s.ownerNames,project:p?{...p,job:exVisibleJob(p.job)}:null,rev:revision,projects:Object.values(s.projects).map(x=>({id:x.id,name:x.name,bank:x.bank,year:x.year,currency:x.currency,status:exStatus(s,x)}))});
 }catch(e){return json({error:e.expressStatus||e.payrollStatus?e.message:'Não foi possível concluir a operação.'},e.expressStatus||e.payrollStatus||500)}
}
