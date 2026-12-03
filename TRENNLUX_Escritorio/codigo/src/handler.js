const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
const idOK=id=>/^[a-zA-Z0-9-]{1,80}$/.test(id);
async function records(bucket,prefix){
 const rows=[];let cursor;
 do{const page=await bucket.list({prefix:prefix+'clients/',cursor});for(const o of page.objects){const item=await bucket.get(o.key);if(item){const c=await item.json();if(!c.deleted)rows.push({...c,rev:item.etag})}}cursor=page.truncated?page.cursor:null}while(cursor);
 return rows.sort((a,b)=>a.name.localeCompare(b.name,'pt'));
}
async function write(bucket,key,c){
 const rev=c.rev;delete c.rev;
 const result=await bucket.put(key,JSON.stringify(c),{onlyIf:rev?{etagMatches:rev}:{etagDoesNotMatch:'*'}});
 return Boolean(result)
}
const titlePatterns={'Reinigung':'reinig|housekeeping|raumpfleg','Transport und Logistik':'lager|logistik|chauffeur','Gastronomie und Hotellerie':'koch|köchin|servicefach|hotellerie','Industrie':'produktion|montage|industrie','Bau':'bau|maurer|gipser','Gesundheit und Pflege':'pflege|gesundheit','Handel und Dienstleistungen':'verkauf|detailhandel','Gartenbau':'garten|gärtner'};
function weeklyPlan(c,day){
 const monday=new Date(day+'T12:00Z');monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const start=monday.toISOString().slice(0,10);
 const prepared=new Set((c.apps||[]).filter(a=>[a.sentDate,a.date].some(d=>d>=start&&d<=day)).map(a=>a.adUrl||a.id)).size;
 const goal=c.weeklyGoal??3;
 return {weeklyGoal:goal,remaining:Math.max(0,goal-prepared)};
}
function criteria(c,day){
 const {kind,received,end}=c.contract||{};let start=c.contract?.start||received;
 if(!c.contract?.start&&kind==='fixed'&&end){const [y,m,d]=end.split('-').map(Number);const t=new Date(Date.UTC(y,m-3,0));t.setUTCDate(Math.min(d,t.getUTCDate()));start=t.toISOString().slice(0,10)}
 const areas=[...(c.areaHistory||[])].reverse().sort((a,b)=>b.date.localeCompare(a.date)).find(x=>x.date<=day)?.areas||[];
 return {...weeklyPlan(c,day),start,areas,postcode:c.profile?.postcode||'',residence:c.profile?.town||'',canton:c.searchSettings?.canton||'',cities:c.searchSettings?.cities||''};
}
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function companyKey(name){
 return normalize(name).replace(/\b(ag|gmbh|sarl|sa)$/, '').replace(/[^a-z0-9]/g,'');
}
function jobRoomContact(content){
 const company=content?.company||{},person=content?.publicContact||{};
 const box=!company.street&&company.postOfficeBoxNumber;
 const street=box?'Postfach '+box:[company.street,company.houseNumber].filter(Boolean).join(' ');
 const town=[(box&&company.postOfficeBoxPostalCode)||company.postalCode,(box&&company.postOfficeBoxCity)||company.city].filter(Boolean).join(' ');
 return {companyAddress:street?[street,town].filter(Boolean).join(', '):'',
  contactPerson:[person.firstName,person.lastName].filter(Boolean).join(' '),
  contactPhone:person.phone||content?.applyChannel?.phoneNumber||company.phone||''};
}

async function reportEmployerContacts(bucket,prefix,id,month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))return json({},400);
 const record=await (await bucket.get(prefix+'clients/'+id))?.json();
 if(!record||record.deleted)return json({},404);
 const apps=record.apps.filter(a=>a.sentDate?.slice(0,7)===month);
 const office=await (await bucket.get(prefix+'office/state.json'))?.json();
 const entries=Object.values(office?.clients||{});
 const directory=new Map(),result=new Map();
 for(const a of apps){
  const key=normalize(a.company);
  if(!directory.has(key)){
   // Include the legal form and require a single matching office record.
   const matches=entries.filter(c=>key&&normalize(c.name)===key);
   const local=matches.length===1?matches[0]:null;
   const payroll=local&&await (await bucket.get(prefix+'payroll/companies/'+local.id+'/state.json'))?.json();
   const company=payroll?.company||{};
   const town=[local?.postcode,local?.town].filter(Boolean).join(' ');
   const address=local?.street?[local.street,town].filter(Boolean).join(', '):'';
   // Published company contact for the legacy Sauberlux application: https://www.sauberlux.ch/impressum
   const published=key==='sauberlux gmbh'?{address:'Wehntalerstrasse 102, 8057 Zürich',phone:'044 350 21 13'}:{};
   directory.set(key,{address:address||published.address||'',contact:company.contactPerson||company.responsible||'',
    phone:company.phone||local?.phone||local?.mobile||published.phone||''});
  }
  let ad={};
  if(a.source==='Job-Room'&&idOK(a.adFile?.id||'')&&a.adFile?.name?.endsWith('.json')){
   const archived=await bucket.get(prefix+'files/'+a.adFile.id);
   if(archived){
    try{ad=jobRoomContact((await archived.json()).jobContent)}catch{/* Older attachments can be non-JSON originals. */}
   }
  }
  const company=directory.get(key);
  result.set(a.id,{address:ad.companyAddress||company.address,contact:ad.contactPerson||company.contact,phone:ad.contactPhone||company.phone});
 }
 return json(Object.fromEntries(result));
}
function adKey(raw){
 if(!raw)return '';
 try{const u=new URL(raw);u.hash='';for(const key of [...u.searchParams.keys()])if(/^(utm_|ref$|source$|tracking)/i.test(key))u.searchParams.delete(key);
 const uuid=u.pathname.match(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/i);
 return uuid?uuid[0].toLowerCase():u.href.replace(/\/$/,'')}catch{return ''}
}
function overlaps(existing,candidate){
 const a=adKey(existing.adUrl),b=adKey(candidate.adUrl);
 if(a&&a===b)return true;
 if(!companyKey(candidate.company)||companyKey(existing.company)!==companyKey(candidate.company))return false;
 if(!b)return true;
 if(!a)return false;
 if(normalize(existing.job)!==normalize(candidate.job))return false;
 if(existing.city&&candidate.city&&normalize(existing.city)!==normalize(candidate.city))return false;
 // Distinct employer requisitions can have identical titles at the same branch.
 return !(existing.employerRef&&candidate.employerRef&&normalize(existing.employerRef)!==normalize(candidate.employerRef));
}
function knownOffer(apps,url,company,job,city,employerRef){
 return apps.some(a=>overlaps(a,{adUrl:url,company,job,city,employerRef}));
}
function uniqueCv(c){
 const matches=(c.docs||[]).filter(d=>d.id&&d.file?.id&&/lebenslauf|curr[ií]cul|\bcv\b/i.test([d.kind,d.name,d.file.name].join(' ')));
 return matches.length===1?[matches[0].id]:[];
}
async function spontaneous(req,bucket,prefix,c,day){
 const cfg=criteria(c,day),b=await req.json();
 if(!cfg.remaining)return json({state:'weekly_goal_reached'});
 if(!cfg.residence||!cfg.start||cfg.start>day||!cfg.areas.includes(b.area)||b.day!==day||!c.active)return json({state:'ineligible'},422);
 const runs=(c.portalRuns||[]).filter(r=>r.day===day);
 if(!['Job-Room','Indeed','jobs.ch','JobScout24'].every(source=>runs.some(r=>r.source===source))||c.apps.some(a=>a.date===day&&a.adUrl&&!a.sentDate)||c.apps.some(a=>a.originalVerified&&!a.sentDate))return json({state:'search_incomplete_or_offer_available'});
 if(![b.company,b.city,b.job,b.regionEvidence].every(x=>typeof x==='string'&&x.trim()&&x.length<=600)||!companyKey(b.company))return json({},400);
 let url;try{url=new URL(b.companyUrl);if(url.protocol!=='https:'||url.username||url.password)throw Error()}catch{return json({},400)}

 if(c.apps.some(a=>overlaps(a,{company:b.company})))return json({state:'company_already_used'});
 let contactSource='';try{const source=new URL(b.spontaneousContactSource);if(source.protocol==='https:'&&source.hostname.replace(/^www\./,'')===url.hostname.replace(/^www\./,''))contactSource=source.href}catch{}
 c.apps.push({id:crypto.randomUUID(),contactEmail:mailAddress.test(b.contactEmail||'')?b.contactEmail:'',companyAddress:typeof b.companyAddress==='string'?b.companyAddress.trim().slice(0,500):'',contactPhone:typeof b.contactPhone==='string'?b.contactPhone.trim().slice(0,80):'',contactPerson:typeof b.contactPerson==='string'?b.contactPerson.trim().slice(0,160):'',spontaneousContactSource:contactSource,kind:'spontaneous',date:day,company:b.company.trim(),job:b.job.trim(),city:b.city.trim(),companyUrl:url.href,regionEvidence:b.regionEvidence,areas:[b.area],docs:uniqueCv(c)});
 return await write(bucket,prefix+'clients/'+c.id,c)?json({state:'draft_created'}):json({error:'retry'},409);
}
function listingUrl(source,input){
 const u=new URL(input);
 if(u.protocol!=='https:'||u.port||u.username||u.password)throw Error();
 const h=u.hostname.replace(/^www\./,'');
 if(source==='Job-Room'&&h==='job-room.ch'&&/^\/job-search\/[a-f0-9-]{36}\/?$/i.test(u.pathname))return u.origin+u.pathname;
 if(source==='Indeed'&&h==='ch.indeed.com'&&u.pathname==='/viewjob'&&/^[a-z0-9]{8,32}$/i.test(u.searchParams.get('jk')||''))return 'https://ch.indeed.com/viewjob?jk='+u.searchParams.get('jk');
 if(source==='jobs.ch'&&h==='jobs.ch'&&/^\/(de|fr|en)\/[^/]+\/detail\/[a-f0-9-]{36}\/?$/i.test(u.pathname))return u.origin+u.pathname;
 if(source==='JobScout24'&&h==='jobscout24.ch'&&/^\/(de|fr|en)\/(job|emploi|stelle)\/[^?#]+/i.test(u.pathname))return u.origin+u.pathname;
 throw Error();
}
async function storePortal(req,bucket,prefix,c,day){
 const cfg=criteria(c,day);
 if(!c.active||!cfg.residence||!cfg.start||day<cfg.start||!cfg.areas.length)return json({state:'skipped'});
 const b=await req.json(),{source,state,offer}=b;
 if(b.day!==day||!['Job-Room','jobs.ch','Indeed','JobScout24'].includes(source)||!['checked','unavailable'].includes(state))return json({error:'Invalid search'},400);
 const key=day+' '+source;
 c.portalRuns=(c.portalRuns||[]).filter(r=>r.day>=new Date(Date.now()-30*86400000).toISOString().slice(0,10));
 const previous=c.portalRuns.find(r=>r.key===key);
 if(previous&&previous.state!=='unavailable'&&!offer)return json(previous);
 let note=state==='unavailable'?'acesso indisponível':'sem oferta compatível verificada',added=0;
 if(offer&&!cfg.remaining)return json({state:'weekly_goal_reached'});
 if(offer){
  if(state!=='checked'||!cfg.areas.includes(offer.area)||![offer.job,offer.company,offer.city].every(x=>typeof x==='string'&&x.trim()&&x.length<=300))return json({error:'Invalid offer'},400);
  let url;try{url=listingUrl(source,offer.url)}catch{return json({error:'Invalid listing URL'},400)}
  if(knownOffer(c.apps,url,offer.company,offer.job,offer.city,offer.employerRef))note='oferta já registada';
  else{
   c.apps.push({id:crypto.randomUUID(),source,date:day,consulted:day,adUrl:url,companyAddress:typeof offer.companyAddress==='string'?offer.companyAddress.trim().slice(0,500):'',contactPhone:typeof offer.contactPhone==='string'?offer.contactPhone.trim().slice(0,80):'',contactPerson:typeof offer.contactPerson==='string'?offer.contactPerson.trim().slice(0,160):'',contactEmail:mailAddress.test(offer.contactEmail||'')?offer.contactEmail:'',job:offer.job,company:offer.company,city:offer.city,employerRef:typeof offer.employerRef==='string'?offer.employerRef.slice(0,100):'',areas:[offer.area],criteria:offer.area,docs:uniqueCv(c)});
   note='1 nova oferta';added=1;
  }
 }
 if(previous?.added&&!added)return json(previous);
 added+=previous?.added||0;
 if(added)note=added+' nova(s) oferta(s)';
 const run={key,day,source,state,note,added};
 c.portalRuns=c.portalRuns.filter(r=>r.key!==key);c.portalRuns.unshift(run);
 if(!await write(bucket,prefix+'clients/'+c.id,c))return json({error:'retry'},409);
 return json(run);
}
async function search(bucket,prefix,c,slot){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
 const monday=new Date(day+'T12:00Z');monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const week=monday.toISOString().slice(0,10),settings=c.searchSettings;
 const {start,areas}=criteria(c,day);
 if(!settings?.canton||!c.active||!start||day<start||!areas.length)return 'Confirma a data de início, as áreas em vigor e o cantão para esta data.';
 if(slot&&c.scheduledSearchDay===day)return 'Pesquisa de hoje já concluída.';
 const urls=new Set(c.apps.map(a=>a.adUrl)),weekly=new Set(c.apps.filter(a=>a.originalVerified&&a.adFile&&a.adUrl&&a.consulted>=week&&a.consulted<=day).map(a=>a.adUrl));
 const cities=(settings.cities||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);let added=0;
 for(const area of areas){
 if(slot ? added>=1 : weekly.size+added>=(c.weeklyGoal??3))break;
 const term=area.split(' · ').pop();const query=term.includes(' und ')?(titlePatterns[term]?.split('|')[0]||term):term;
 const r=await fetch('https://www.job-room.ch/jobadservice/api/jobAdvertisements/_search?page=0&size=40&sort=date_desc',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({keywords:[query],cantonCodes:[settings.canton],displayRestricted:false,onlineSince:30,professionCodes:[],communalCodes:[],workloadPercentageMin:0,workloadPercentageMax:100})});
 if(!r.ok)throw Error('Job-Room HTTP '+r.status);
 for(const row of await r.json()){
 const ad=row.jobAdvertisement,content=ad?.jobContent,local=content?.location,desc=content?.jobDescriptions?.find(x=>x.languageIsoCode==='de')||content?.jobDescriptions?.[0];
 if(ad?.status!=='PUBLISHED_PUBLIC'||!idOK(ad.id)||local?.cantonCode!==settings.canton||!desc?.description||!content.company?.name||ad.publication?.publicationEndDate?.slice(0,10)<day)continue;
 if(!desc.title)continue;const job=desc.title.replace(/<[^>]*>/g,'');if(!(titlePatterns[term]||term.toLowerCase()).split('|').some(w=>job.toLowerCase().includes(w)))continue;
 if(cities.length&&!cities.includes(local.city?.toLowerCase()))continue;
 const url='https://www.job-room.ch/job-search/'+ad.id;if(knownOffer(c.apps,url,content.company.name,job,local.city))continue;
 const file=crypto.randomUUID();await bucket.put(prefix+'files/'+file,JSON.stringify(ad));
 c.apps.push({id:crypto.randomUUID(),date:day,consulted:day,adFile:{id:file,name:'Job-Room-'+ad.id+'.json'},adUrl:url,areas,criteria:term,docs:uniqueCv(c),job,source:"Job-Room",city:local.city,company:content.company.name,...jobRoomContact(content)});
 added++;urls.add(url);if(slot ? added>=1 : weekly.size+added>=(c.weeklyGoal??3))break;
 }}
 c.searchNote=added+' novas ofertas. '+weekly.size+' documentadas nesta semana.';c.lastSearch=day;if(slot){
  c.scheduledSearchDay=day;
  c.searchRuns=[{time:new Date().toISOString(),added,note:'Job-Room · '+c.searchNote},...(c.searchRuns||[])].slice(0,12);
 }
 if(!await write(bucket,prefix+'clients/'+c.id,c))throw Error('conflict');return c.searchNote
}
async function archiveScheduledListing(req,bucket,prefix,c,day){
 const form=await req.formData(),app=c.apps.find(a=>a.id===form.get('appId'));
 if(!app||app.kind==='spontaneous'||!app.adUrl||app.adUrl!==form.get('url')||app.sentDate||app.proof)return json({error:'Anúncio indisponível.'},409);
 if(app.originalVerified&&app.adFile)return json({state:'already_archived'});
 const file=form.get('original'),published=form.get('publicationDate'),address=form.get('companyAddress');
 if(form.get('verified')!=='true'||typeof address!=='string'||!address.trim()||address.length>500||!/^\d{4}-\d{2}-\d{2}$/.test(published)||published>day||!file||typeof file.arrayBuffer!=='function'||file.size<8||file.size>8*1024*1024)return json({error:'Confirma o original, a morada e a data de publicação.'},422);
 const signature=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const ext=[137,80,78,71,13,10,26,10].every((b,i)=>signature[i]===b)?'png':String.fromCharCode(...signature.slice(0,5))==='%PDF-'?'pdf':null;
 if(!ext)return json({error:'O original deve ser uma captura PNG ou um PDF.'},422);
 const id=crypto.randomUUID(),key=prefix+'files/'+id;
 await bucket.put(key,file.stream());
 for(const [key,limit] of [['contactPhone',80],['contactPerson',160]]){
  const value=form.get(key);
  if(typeof value==='string'&&value.trim())app[key]=value.trim().slice(0,limit);
 }
 Object.assign(app,{adFile:{id,name:'Inserat-'+app.id+'.'+ext},originalVerified:true,publicationDate:published,consulted:day,companyAddress:address.trim()});
 if(!await write(bucket,prefix+'clients/'+c.id,c)){await bucket.delete(key);return json({error:'retry'},409)}
 return json({state:'archived'});
}
async function scheduleRoute(req,env,path){
 const proof=req.headers.get('X-RAV-Schedule')||'';
 if(!env.RAV_SCHEDULE_HASH||proof.length!==64||hex(await crypto.subtle.digest('SHA-256',encoder.encode(proof)))!==env.RAV_SCHEDULE_HASH)return json({},403);
 const bucket=env.BUCKET;
 if(path==='/scheduled/verify/advertisement'&&req.method==='GET'){
  const prefix='schedule/verification/',row=await bucket.get(prefix+'clients/demo');
  const url=new URL(req.url).searchParams.get('url');
  const app=row&&(await row.json()).apps.find(a=>a.adUrl===url&&a.adFile);
  if(!app)return json({},404);
  const original=await bucket.get(prefix+'files/'+app.adFile.id);
  return original?json(await original.json()):json({},404);
 }
 if(path==='/scheduled/verify'&&req.method==='POST'){
  const prefix='schedule/verification/', id='demo';
  await bucket.put(prefix+'clients/'+id,JSON.stringify({id,name:'Ensaio',active:true,contract:{start:'2026-01-01'},areaHistory:[{date:'2026-01-01',areas:['Limpezas · Reinigung','Construção · Bau']}],searchSettings:{canton:'ZH',cities:''},apps:[],docs:[]}),{onlyIf:{etagDoesNotMatch:'*'}});
  const read=async()=>{const row=await bucket.get(prefix+'clients/'+id);return {...await row.json(),rev:row.etag}};
  try{
   const note=await search(bucket,prefix,await read(),true);
   const saved=await read(),offer=saved.apps.at(-1);
   await search(bucket,prefix,saved,true);
   return json({note,count:saved.apps.length,afterRepeat:(await read()).apps.length,archived:!!(offer&&await bucket.head(prefix+'files/'+offer.adFile.id)),title:offer?.job,company:offer?.company,url:offer?.adUrl});
  }catch(e){return json({error:e.message.slice(0,180)},502)}
 }
 if(path==='/scheduled/verify/sources'&&req.method==='POST'){
  const prefix='schedule/verification/',obj=await bucket.get(prefix+'clients/demo');
  if(!obj)return json({},404);
  return storePortal(req,bucket,prefix,{...await obj.json(),rev:obj.etag},new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()));
 }
 let owner=await bucket.get('schedule/owner');
 if(!owner){
  const scopes=[];let cursor;
  do{
   const page=await bucket.list({delimiter:'/',cursor});
   for(const dir of page.delimitedPrefixes||[]){
    if(['fixed-synthetic-sauberlux-test/','service-scoped-synthetic-test/','schedule/'].includes(dir))continue;
    if((await bucket.list({prefix:dir+'clients/',limit:1})).objects.length)scopes.push(dir);
   }
   cursor=page.truncated?page.cursor:null;
  }while(cursor);
  if(!scopes.length)return json({clients:[],total:0});
  if(scopes.length!==1)return json({error:'A identificação do titular requer confirmação.'},409);
  await bucket.put('schedule/owner',scopes[0],{onlyIf:{etagDoesNotMatch:'*'}});
  owner=await bucket.get('schedule/owner');
 }
 const prefix=await owner.text(),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
 const summary=c=>({criteria:criteria(c,day),id:c.id,active:!!c.active,configured:!!c.profile?.town,start:!!(c.contract?.start||c.contract?.received||c.contract?.end),areas:!!(c.areaHistory||[]).some(x=>x.date<=day&&x.areas?.length),lastCompleted:c.scheduledSearchDay||null});
 if(path==='/scheduled/clients'&&req.method==='GET'){const clients=(await records(bucket,prefix)).map(summary);return json({date:day,total:clients.length,clients})}
 const id=path.split('/')[2];
 if(!idOK(id||'')||req.method!=='POST')return json({},404);
 const obj=await bucket.get(prefix+'clients/'+id);if(!obj)return json({},404);
 const c={...await obj.json(),rev:obj.etag};
 if(c.deleted)return json({},404);
 if(!c.active||!c.profile?.town)return json({state:'skipped',...summary(c)});
 if(path==='/scheduled/'+id+'/original')return archiveScheduledListing(req,bucket,prefix,c,day);
 if(path==='/scheduled/'+id+'/mail'){
  const data=await req.json();
  if(!data.appId){const cfg=await mailConfig(env,bucket,prefix);return json({...await checkMailKey(cfg),pending:c.apps.filter(a=>!a.sentDate&&!a.proof&&!scheduledMailReady(a)).map(a=>({id:a.id,company:a.company,url:a.adUrl||null,missing:scheduledMailMissing(a)})),drafts:c.active?c.apps.filter(a=>!a.sentDate&&!a.proof&&scheduledMailReady(a)).map(a=>({id:a.id,company:a.company,kind:a.kind||'listing',spontaneousContactSource:a.spontaneousContactSource||'',job:a.job,city:a.city,contactPerson:a.contactPerson||'',adUrl:a.adUrl||'',contactEmail:a.contactEmail,attachments:a.docs.map(id=>c.docs?.find(d=>d.id===id)?.file?.name||null),dossierSummary:c.mailProfile||'',suggestedBody:applicationMail(c,a)})):[]})}
  return sendMail({scheduled:true,json:async()=>data},env,bucket,prefix,id);
 }
 if(path==='/scheduled/'+id+'/spontaneous')return spontaneous(req,bucket,prefix,c,day);
 if(path==='/scheduled/'+id+'/sources')return storePortal(req,bucket,prefix,c,day);
 if(path!=='/scheduled/'+id)return json({},404);
 return json({state:'consult_portals',...summary(c)});
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url),path=url.pathname,user=req.headers.get('oai-authenticated-user-id');
 if(path.startsWith('/express-worker/'))return exWorkRoute(req,env,path,ctx);
 if(path.startsWith('/scheduled/'))return scheduleRoute(req,env,path);
 if(path==='/health/gmx'&&req.method==='GET'){
  try{
   const r=await fetch(env.GMX_RELAY_URL,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.RAV_RELAY_TOKEN,'Content-Type':'application/json'},body:'{}'});
   const body=await r.text();
   return json({ready:r.status===400&&body.includes('"state":"rejected"'),upstream:r.status,code:body.match(/(?:error code:|Error)\s*(1[0-9]{3})/i)?.[1]||null});
  }catch{return json({ready:false,networkError:true})}
 }
 if(req.method==='GET'&&path==='/escritorio/manifest.webmanifest'){
  return Response.json({id:'/escritorio',name:'TRENNLUX Escritório',short_name:'TRENNLUX',lang:'pt-PT',start_url:'/escritorio',scope:'/escritorio',display:'standalone',theme_color:'#cf9634',background_color:'#f7f8fa',icons:[192,512].map(n=>({src:'/escritorio/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))},{headers:{'Content-Type':'application/manifest+json'}});
 }
 if(req.method==='GET'&&path==='/manifest.webmanifest')return Response.json({id:'/',name:'TRENNLUX Escritório',short_name:'TRENNLUX',start_url:'/escritorio/rav',scope:'/',display:'standalone',theme_color:'#231f18',background_color:'#faf9f4',icons:[192,512].map(n=>({src:'/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))});
 if(req.method==='GET'&&Object.hasOwn(installIcons,path))return new Response(Uint8Array.from(atob(installIcons[path]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});
 if(path==='/'&&req.method==='GET'){
  const ravLink=['cliente','teste','instalar','seccao'].some(key=>url.searchParams.has(key));
  return Response.redirect(url.origin+(ravLink?'/escritorio/rav':'/escritorio')+url.search,302);
 }
 // Bookmarks from the former Sauberlux payroll bridge now open the native Taskio screen.
 if(req.method==='GET'&&path==='/escritorio'&&url.searchParams.get('area')==='ordenados'&&url.searchParams.get('taskio')==='bea096be-9cf8-4923-9ec5-4f2bb035cecc')return Response.redirect('https://taskio-wdw0.onrender.com/?view=salarios',302);
 if(!user&&(['/escritorio','/escritorio/rav'].includes(path)||exIsPage(path)))return Response.redirect(url.origin+'/signin-with-chatgpt?return_to='+encodeURIComponent(path+url.search),302);
 if(!user)return json({},401);
 if(!['HEAD','GET'].includes(req.method)&&(req.headers.get('Origin')!==url.origin||req.headers.get('X-RAV-Write')!=='1'))return json({},403);
 const bucket=env.BUCKET,prefix=encodeURIComponent(user)+'/';
 try{
 const extraLogin=env.RAV_EXTRA_LOGIN!=='paused';
 if(extraLogin){const gate=await passwordGate(req,bucket,prefix,path);if(gate)return gate}
 else if(path.startsWith('/auth/'))return json({},404);
 if(path==='/escritorio/rav'&&req.method==='GET')return new Response(html.replace('/*LOGIN_MODE*/',()=>extraLogin?'':"document.getElementById('lockApp').hidden=true;").replace('/*DEVICE_CLIENT*/',()=>extraLogin?'('+deviceClient.toString()+')();':''),{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}});
 if(path==='/escritorio/taskio/pair'&&req.method==='POST')return await payrollTaskioPair(req,bucket,prefix,user,env).catch(e=>json({error:e.payrollStatus?e.message:'Ligação ao Taskio: '+String(e.message).slice(0,180)},e.payrollStatus||502));
 if(path==='/escritorio/rav-form.pdf'&&req.method==='GET')return new Response(Uint8Array.from(atob(ravForm716),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/pdf','Cache-Control':'private, max-age=86400'}});
 if(path==='/escritorio'||path.startsWith('/escritorio/'))return await officeRoute(req,bucket,prefix,path,ctx);
 if(path==='/api/mail-settings')return await mailSettings(req,env,bucket,prefix);
 if(path==='/api/mail-test-status'&&req.method==='GET'){
  const cfg=await mailConfig(env,bucket,prefix);
  if(!cfg.apiKey)return json({status:'Chave de envio em falta.'});
  let r;
  try{r=await fetch('https://eu-api.smtp2go.com/v3/activity/search',{method:'POST',redirect:'manual',headers:{'X-Smtp2go-Api-Key':cfg.apiKey,'Content-Type':'application/json'},body:JSON.stringify({search_recipient:'info@sauberlux.ch',search_subject:'Teste de envio do RAV Assist',search_subject_op:'equals',start_date:new Date(Date.now()-4*86400000).toISOString(),limit:10})})}
  catch{return json({status:'Ligação ao histórico do SMTP2GO indisponível.'})}
  const raw=await r.text();let d;try{d=JSON.parse(raw).data}catch{}
  if(Array.isArray(d?.events)&&r.ok)return json({status:d.events.length?'Último evento do teste: '+String(d.events[0].event||d.events[0].event_type||'registado').slice(0,70):'Sem registo do teste no histórico do SMTP2GO.'});
  const code=String(d?.error_code||raw.match(/(?:error code:|Error)\s*(1[0-9]{3})/i)?.[1]||'').replace(/[^a-z0-9_.-]/gi,'').slice(0,80);
  const detail=String(d?.error||'').replaceAll(cfg.apiKey,'[chave]').replace(/api-[A-Za-z0-9_-]{12,}/g,'[chave]').slice(0,600);
  return json({status:'Consulta do histórico: HTTP '+r.status+(code?' ('+code+')':'')+'. '+detail});
 }
 if(path==='/api/candidate-preview'&&req.method==='POST'){
  const {id}=await req.json();if(!idOK(id||''))return json({},400);
  const rec=await bucket.get(prefix+'clients/'+id),candidate=rec&&await rec.json();
  if(!candidate?.active||candidate.deleted)return json({error:'Ficha indisponível.'},422);
  const cfg=await mailConfig(env,bucket,prefix),reply=candidate.profile?.email||candidate.gmxAddress;
  if(!mailAddress.test(reply||''))return json({error:'Falta o e-mail de resposta do candidato.'},422);
  const root=prefix+'diagnostics/candidate-preview/',doc={id,name:candidate.name,active:true,profile:{email:reply},docs:[],apps:[{id:'preview',docs:[]}]};
  const history=await bucket.get(root+'mail/'+id+'/preview');
  if(history&&(await history.json()).result)return json({ok:true,previous:true});
  await bucket.put(root+'clients/'+id,JSON.stringify(doc),{onlyIf:{etagDoesNotMatch:'*'}});
  return sendMail({json:async()=>({appId:'preview',to:'info@sauberlux.ch',subject:'TESTE RAV Assist · '+mailDisplayName(candidate.name),body:'Olá, equipa Sauberlux. Esta mensagem de teste permite conferir o nome do remetente e o endereço de resposta de uma candidatura. Ao escolher Responder, verão o endereço do candidato. Não é necessário responder.\n\n'+mailDisplayName(candidate.name)})},{...env,RAV_MAIL_FROM:cfg.from,RAV_MAIL_API_KEY:cfg.apiKey},bucket,root,id);
 }
 if(path==='/api/mail-test'&&req.method==='POST'){
  const cfg=await mailConfig(env,bucket,prefix);
  if(!cfg.apiKey||!mailAddress.test(cfg.from))return json({error:'Falta configurar o envio do escritório.'},422);
  const testPrefix=prefix+'diagnostics/sauberlux/',id='test';
  const record={id,name:'RAV Assist · Teste',active:true,profile:{email:cfg.from},docs:[],apps:[{id:'mail-test',docs:[]}]};
  await bucket.put(testPrefix+'clients/'+id,JSON.stringify(record),{onlyIf:{etagDoesNotMatch:'*'}});
  const existing=await bucket.get(testPrefix+'mail/'+id+'/mail-test');
  if(existing&&(await existing.json()).result)return json({ok:true,previous:true});
  return sendMail({json:async()=>({appId:'mail-test',to:'info@sauberlux.ch',subject:'Teste de envio do RAV Assist',body:'Olá, equipa Sauberlux. Esta é uma mensagem de teste do RAV Assist para confirmar a ligação de e-mail do escritório TRENNLUX.'})},{...env,RAV_MAIL_FROM:cfg.from,RAV_MAIL_API_KEY:cfg.apiKey},bucket,testPrefix,id);
 }
 if(path==='/api/gmx-test'&&req.method==='POST'){
 const testPrefix='fixed-synthetic-sauberlux-test/v2/',id='sandra-test',doc='anexo';
 const {password}=await req.json();
 const c={id,name:'Teste',active:true,gmxAddress:'sandra.almeida@gmx.ch',docs:[{id:doc,file:{id:doc,name:'Testbewerbung.txt'}}],apps:[{id:'teste',docs:[doc]}]};
 await bucket.put(testPrefix+'files/'+doc,'Technischer Test: fiktive Spontanbewerbung. Keine echte Bewerbung.',{onlyIf:{etagDoesNotMatch:'*'}});
 await bucket.put(testPrefix+'clients/'+id,JSON.stringify(c),{onlyIf:{etagDoesNotMatch:'*'}});
 const existing=await bucket.get(testPrefix+'mail/'+id+'/teste');
 if(existing&&(await existing.json()).result)return json({ok:true});
 return await sendMail({legacyTest:true,json:async()=>({password,appId:'teste',to:'info@sauberlux.ch',subject:'TEST – Spontanbewerbung',body:'Guten Tag, dies ist eine fiktive Spontanbewerbung zum Test des E-Mail-Versands von RAV Assist. Im Anhang finden Sie das Testdokument. Es ist keine Bearbeitung erforderlich. Freundliche Grüsse, RAV Assist'})},env,bucket,testPrefix,id);
 }
 if(path==='/pdf-lib.js'&&req.method==='GET')return new Response(pdfLibSource,{headers:{'Content-Type':'application/javascript','Cache-Control':'private, max-age=86400'}});

 if(path==='/icon.png')return new Response(Uint8Array.from(atob(icon),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});
 if(path==='/api/clients'&&req.method==='GET')return json(await records(bucket,prefix));
 const [,api,type,id]=path.split('/');if(api!=='api'||(id&&!idOK(id)))return json({},404);
 if(id&&path==='/api/clients/'+id+'/report-contacts'&&req.method==='GET')return await reportEmployerContacts(bucket,prefix,id,url.searchParams.get('month'));
 if(type==='files'&&!id&&req.method==='POST'){
 if(!req.body||!req.headers.has('content-length')||Number(req.headers.get('content-length'))>33554432)return json({},413);
 const file=crypto.randomUUID();await bucket.put(prefix+'files/'+file,req.body);return json({id:file})}
 if(type==='files'&&id&&req.method==='GET'){const file=await bucket.get(prefix+'files/'+id);return file?new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff','Cache-Control':'private,no-store'}}):json({},404)}
 if(id&&path==='/api/clients/'+id&&req.method==='DELETE'){
  const {rev}=await req.json();
  if(typeof rev!=='string'||!rev)return json({},400);
  const key=prefix+'clients/'+id,entry=await bucket.get(key);
  if(!entry)return json({},404);
  if((await entry.json()).deleted)return json({ok:true});
  // Atomically replace the record so an older save cannot bring it back.
  const deleted=await write(bucket,key,{deleted:true,rev});
  return deleted?json({ok:true}):json({},409);
 }
 if(type==='clients'&&id&&req.method==='PUT'){
 const c=await req.json();if(c.weeklyGoal!==undefined&&(!Number.isSafeInteger(c.weeklyGoal)||c.weeklyGoal<0))return json({error:'Objetivo semanal inválido.'},400);if(Object.hasOwn(c,'deleted')||c.id!==id||!c.name?.trim()||!Array.isArray(c.apps)||!Array.isArray(c.docs))return json({},400);
 const prior=await bucket.get(prefix+'clients/'+id),previous=prior?await prior.json():null;
 if(previous?.deleted)return json({},409);
 const old=previous?.apps||[];
 if(!prior||c.firstName!==undefined||c.lastName!==undefined){
  if(![c.firstName,c.lastName].every(n=>typeof n==='string'&&n.trim()&&n.length<=150))return json({error:'Preenche Vorname e Name.'},400);
  c.name=c.firstName.trim()+' '+c.lastName.trim();
 }
 for(const app of c.apps){
  const before=old.find(x=>x.id===app.id);
  const created=!before,justSent=!before?.sentDate&&app.sentDate;
  if((created||justSent)&&c.apps.some(x=>x.id!==app.id&&(created||x.sentDate||x.proof)&&overlaps(x,app)))return json({error:'Este cliente já tem um registo para esta empresa ou para este anúncio.'},422);
 }
 return await write(bucket,prefix+'clients/'+id,c)?json({ok:true}):json({},409)}
 if(type==='mail'&&id&&req.method==='POST')return await sendMail(req,env,bucket,prefix,id);
 return json({},404)
 }catch(e){return json({error:'Operação indisponível'},e.message==='conflict'?409:502)}
}};
