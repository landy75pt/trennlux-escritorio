// Payroll lives outside the office export. The enclosing handler authenticates the actor
// and verifies the origin and write header before it dispatches this route.
function payrollRequire(ok, message, status = 422) {
 if (!ok) throw Object.assign(new Error(message), {payrollStatus: status});
}
function payrollMonth(value) { return typeof value === 'string' && /^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(value); }
function payrollDate(value) {
 return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function payrollIdentifier(id) {
 return typeof id === 'string' && idOK(id) && !(id in Object.prototype);
}
function payrollCents(value) { return Number.isSafeInteger(value) && value >= 0; }
function payrollNewState() {
 return {schema:1, company:{}, years:{}, employees:{}, cases:{}, runs:{}, attachments:[], payments:[], audit:[], taxTables:{}, certificates:{}};
}
function payrollObject(value) {
 payrollRequire(value && typeof value==='object' && !Array.isArray(value), 'O formulário é inválido.');
 for(const k of Object.keys(value)) payrollRequire(!['prototype','__proto__','constructor'].includes(k),'Campo inválido.');
 return value;
}
function payrollEmployee(state, id) {
 payrollRequire(payrollIdentifier(id) && Object.hasOwn(state.employees,id),'Funcionário desconhecido.',404);
 return state.employees[id];
}
function payrollContract(employee,month) {
 const versions=employee.history.filter(x=>x.effectiveFrom<=month).sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.sequence-b.sequence);
 return versions.at(-1)?.data;
}
function payrollValidated(versions) {
 return versions?.filter(v=>v.status==='validated').at(-1);
}
function payrollLookback(state,employeeId,start) {
 const first=new Date(start.slice(0,7)+'-01T12:00Z'),employee=payrollEmployee(state,employeeId);
 const rows=[];
 for(let n=12;n>=1;n--){
  const date=new Date(first);date.setUTCMonth(date.getUTCMonth()-n);
  const month=date.toISOString().slice(0,7),run=payrollValidated(state.runs[employeeId+'@'+month]);
  const entry=employee.grossHistory?.[month];
  rows.push({month,grossCents:run?.result?.grossCents??entry?.grossCents??null,source:run?'Lohnabrechnung':entry?.source||null});
 }
 const complete=rows.every(row=>payrollCents(row.grossCents));
 const totalCents=complete?rows.reduce((n,r)=>n+r.grossCents,0):null;
 return {rows,complete,totalCents,averageCents:complete?Math.round(totalCents/12):null};
}
function payrollRefreshCases(state,id) {
 for(const c of Object.values(state.cases)) if(c.employeeId===id) c.journal=payrollLookback(state,id,c.start);
}
function payrollCostRows(state,from,to) {
 const rows=new Map();
 for(const versions of Object.values(state.runs)){
  // A later correction flags an issued payslip for review; its booked
  // liability remains visible until a replacement is actually validated.
  const v=versions.filter(v=>v.validatedAt).at(-1);if(!v||v.month<from||v.month>to)continue;
  for(const c of v.result.costs){
   let row=rows.get(c.label);
   if(!row){row={label:c.label,employeeCents:0,employerCents:0,totalCents:0,paidCents:0};rows.set(c.label,row);}
   row.employeeCents+=c.employeeCents;row.employerCents+=c.employerCents;row.totalCents+=c.totalCents;
  }
 }
 for(const p of state.payments){
  if(p.month<from||p.month>to)continue;
  if(!rows.has(p.label))rows.set(p.label,{label:p.label,employeeCents:0,employerCents:0,totalCents:0,paidCents:0});
  rows.get(p.label).paidCents+=p.amountCents;
 }
 return Array.from(rows.values(),r=>({...r,pendingCents:r.totalCents-r.paidCents}));
}
function payrollBenefits(state,employeeId,month,input) {
 const cases=Object.values(state.cases).filter(c=>c.employeeId===employeeId && c.start.slice(0,7)<=month && (!c.end||c.end.slice(0,7)>=month));
 const first=Date.parse(month+'-01'),date=new Date(first);
 date.setUTCMonth(date.getUTCMonth()+1);
 const day=86400000,last=date.getTime()-day,rows=[],issues=[],amounts={ktgCents:0,uvgCents:0};
 for(const c of cases){
  // Daily rate is the insurer's actual rate for this degree of incapacity.
  // An explicit first covered day also supports recurrent KTG claims.
  const wait=c.type==='Unfall'?3:c.waitDays;
  const start=c.firstBenefitDate?Date.parse(c.firstBenefitDate):
   Number.isInteger(wait)?Date.parse(c.start)+wait*day:null;
  const coveredFrom=start===null?null:Math.max(first,start,Date.parse(c.start));
  const coveredTo=Math.min(last,c.end?Date.parse(c.end):last);
  const days=coveredFrom===null?null:Math.max(0,1+(coveredTo-coveredFrom)/day);
  const amount=days===0?0:payrollCents(c.dailyBenefitCents)&&days!==null?days*c.dailyBenefitCents:null;
  const field=c.type==='Unfall'?'uvgCents':'ktgCents';
  rows.push({caseId:c.id,type:c.type,from:coveredFrom===null?null:new Date(coveredFrom).toISOString().slice(0,10),to:new Date(coveredTo).toISOString().slice(0,10),days,dailyBenefitCents:c.dailyBenefitCents??null,payer:c.payer??null,amountCents:amount});
  if(days===0)continue;
  if(!['insurer','employer'].includes(c.payer))issues.push('Confirma quem paga o Taggeld no processo de baixa.');
  if(c.payer==='insurer')continue;
  if(amount===null)issues.push('Falta o primeiro dia coberto ou o Taggeld diário confirmado pela seguradora.');
  else amounts[field]+=amount;
 }
 const relevant=rows.filter(r=>r.days>0&&r.payer!=='insurer');
 if(relevant.some((r,i)=>relevant.slice(i+1).some(other=>r.from<=other.to&&r.to>=other.from)))issues.push('Confirma a repartição do Taggeld entre os processos sobrepostos.');
 const prepared={...input};
 const override=input.benefitOverride===true;
 if(override && !String(input.benefitReference||'').trim())issues.push('Indica a liquidação da seguradora que comprova a correção.');
 for(const [type,field] of [['Krankheit','ktgCents'],['Unfall','uvgCents']]){
  const same=rows.filter(r=>r.type===type);
  if(!same.length)continue;
  if(same.every(r=>r.payer==='insurer')){
   prepared[field]=0;
   if(input[field]>0)issues.push('O Taggeld pago diretamente pela seguradora deve ficar fora do pagamento salarial.');
  }else if(override){
   if(!payrollCents(input[field]))issues.push('Indica o montante final de Taggeld confirmado para '+type+'.');
  }else{
   if(input[field]>0&&input[field]!==amounts[field])issues.push('Confirma e justifica a correção do Taggeld.');
   prepared[field]=amounts[field];
  }
 }
 // Confirmed remittances can replace an estimated daily basis, but not ambiguous payer information.
 const unresolved=override && input.benefitReference?issues.filter(x=>!x.startsWith('Falta o primeiro')&&!x.includes('sobrepostos')):issues;
 return {prepared,rows,issues:[...new Set(unresolved)]};
}
async function payrollDigest(text) {
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
async function payrollVersion(state,body,companyBase,bucket,scope,now) {
 const {employeeId,month}=body,employee=payrollEmployee(state,employeeId);
 payrollRequire(payrollMonth(month),'Indica o período salarial.');
 const key=employeeId+'@'+month,versions=state.runs[key]??=[];
 const person=payrollContract(employee,month);
 payrollRequire(person,'Falta a configuração contratual para este mês.');
 const year=month.slice(0,4),config=state.years[year];
 payrollRequire(config,'Falta a configuração anual da empresa.');
 const previous=Object.values(state.runs).map(payrollValidated).filter(v=>v&&v.employeeId===employeeId&&v.month<month&&v.month.startsWith(year)).sort((a,b)=>a.month.localeCompare(b.month));
 const latest=versions.at(-1);
 const validating=body.action==='validate';
 if(validating) payrollRequire(latest?.status==='draft','Calcula primeiro a folha a validar.');
 const input=validating?latest.input:payrollObject(body.data);
 const source=await payrollSourceForRun(bucket,scope,companyBase.id,employeeId,month);
 if(validating && JSON.stringify(latest.input.taskio||null)!==JSON.stringify(source))payrollRequire(false,'As horas, férias ou ausências mudaram no Taskio. Volta a calcular a folha.',409);
 if(!validating){
  delete input.taskio;
  if(source){
   if(person.salaryType==='hourly')payrollRequire(Math.abs(input.hours*60-source.minutes)<0.01,'As horas diferem do registo do Taskio. Confere o registo e volta a calcular.',409);
   input.taskio=source;
  }
 }
 const meta=person.subjectToQst?state.taxTables[year+'-'+person.taxCanton]:null;
 const tax=meta?await (await bucket.get(scope+'tariffs/'+meta.sha256+'.json'))?.json():null;
 const benefits=payrollBenefits(state,employeeId,month,input);
 if(source && person.salaryType==='hourly' && benefits.prepared.extraHours){
  payrollRequire(Number.isFinite(benefits.prepared.extraHours)&&benefits.prepared.extraHours>=0&&benefits.prepared.extraHours<=input.hours,'As Überstunden devem estar incluídas no total de horas do Taskio.');
  benefits.prepared.hours=input.hours-benefits.prepared.extraHours;
 }
 const result=await payrollCalculate({period:month,employee:person,config,input:benefits.prepared,history:previous.map(v=>v.result),tax,
  cases:Object.values(state.cases).filter(c=>c.employeeId===employeeId && c.start.slice(0,7)<=month && (!c.end||c.end.slice(0,7)>=month))});
 result.benefits=benefits.rows;
 if(benefits.issues.length){result.issues=[...result.issues,...benefits.issues];result.validatable=false;}
 const company={...companyBase,...state.company};
 if(company.logo){
  company.logoId=await payrollDigest(company.logo);
  state.logos??={};state.logos[company.logoId]=company.logo;delete company.logo;
 }
 const deps=await payrollDigest(JSON.stringify([person,config,company,meta?.sha256??null,previous.map(v=>v.id)]));
 if(validating){
  payrollRequire(latest.deps===deps && JSON.stringify(latest.result)===JSON.stringify(result),'Os dados mudaram. Volta a calcular a folha.',409);
  payrollRequire(result.validatable,'Verifica a folha: '+(result.issues||[]).join(' '));
  latest.status='validated';latest.validatedAt=now;
  for(const cert of state.certificates?.[employeeId+'@'+year]||[])if(cert.status==='validated')cert.status='requiresReview';
  // Later calculations depend on earlier bases and annual caps. Preserve their
  // original snapshots, requiring explicit recalculation in chronological order.
  for(const others of Object.values(state.runs))for(const v of others){
   if(v.employeeId===employeeId&&v.month>month&&v.month.startsWith(year)&&v.status==='validated')v.status='requiresReview';
  }
  payrollRefreshCases(state,employeeId);return;
 }
 versions.push({id:crypto.randomUUID(),version:versions.length+1,month,employeeId,input,result,status:'draft',createdAt:now,employee:person,company,settings:config,deps});
}
async function payrollStoreTax(state,ctx,year,canton,load){
 let file;
 try{file=payrollTaxFile(year,canton);}catch(e){payrollRequire(false,e.message);}
 let table;
 try{table=await load(file);}catch(e){payrollRequire(false,e.message||'Falha ao verificar a tabela da ESTV.');}
 payrollRequire(table.sha256===file[0],'Falta a identificação da tabela verificada.');
 await ctx.bucket.put(ctx.scope+'tariffs/'+table.sha256+'.json',JSON.stringify(table),{onlyIf:{etagDoesNotMatch:'*'}});
 state.taxTables[year+'-'+canton]={year,canton,sha256:table.sha256,source:table.source,createdAt:ctx.now,model:table.model};
}
async function payrollChange(state,b,ctx){
 const now=ctx.now;
 switch(b.action){
 case 'archiveRoster':{
  const company=ctx.companyBase.id;
  payrollRequire(b.companyId===company&&Array.isArray(b.employees)&&b.employees.length>0&&b.employees.length<=500,'Empresa ou lista inválida.');
  const prefix=ctx.scope.slice(0,-('payroll/companies/'+company+'/').length);
  const office=await (await ctx.bucket.get(prefix+'office/state.json')).json();
  const ids=new Set(office.documents.filter(d=>d.client===company).map(d=>d.id));
  for(const person of b.employees){
   const {name,address,birthDate,documents}=payrollObject(person);
   payrollRequire(typeof name==='string'&&name.trim()&&name.length<=180&&typeof address==='string'&&address.length<=400&&(!birthDate||payrollDate(birthDate)),'Dados pessoais inválidos.');
   payrollRequire(Array.isArray(documents)&&documents.length>0&&documents.every(id=>ids.has(id)),'Confere a associação dos documentos à empresa.');
   const matches=Object.values(state.employees).filter(e=>e.name.toLowerCase()===name.trim().toLowerCase());
   payrollRequire(matches.length<=1&&(!matches[0]?.birthDate||!birthDate||matches[0].birthDate===birthDate),'A identificação do funcionário precisa de revisão.');
   const personId=matches[0]?.id||crypto.randomUUID();
   const employee=state.employees[personId]??={id:personId,name:name.trim(),address,birthDate,history:[],grossHistory:{},archiveOnly:true};
   employee.archiveDocuments=[...new Set([...(employee.archiveDocuments||[]),...documents])];
  }
  break;}
 case 'taskioRoster':{
  const company=ctx.companyBase.id, prefix=ctx.scope.slice(0,-('payroll/companies/'+company+'/').length);
  const registry=await ctx.bucket.get(prefix+'payroll-integrations/taskio.json'),link=registry&&(await registry.json()).links[company];
  payrollRequire(link,'Liga primeiro a empresa ao Taskio.');
  const remote=await payrollTaskioExport(link.token,link.tenant,ctx.now.slice(0,7));
  for(const row of remote.employees){
   payrollRequire(typeof row.name==='string'&&row.name.trim()&&row.name.length<=180,'Nome de funcionário inválido no Taskio.');
   const id='taskio-'+row.id, existing=state.employees[id];
   // If an office identity already exists, leave the explicit mapping to its owner.
   if(Object.values(link.mappings).includes(row.id)||(!existing&&Object.values(state.employees).some(e=>e.name.trim().toLocaleLowerCase()===row.name.trim().toLocaleLowerCase())))continue;
   if(existing){if(!existing.history.length){existing.name=row.name;existing.active=row.active!==false}continue}
   state.employees[id]={id,name:row.name,active:row.active!==false,history:[],grossHistory:{}};
  }break;}
 case 'company':{
  const d=payrollObject(b.data);
  if(Object.hasOwn(d,'active')){
   payrollRequire(typeof d.active==='boolean','Estado da empresa inválido.');
   state.company.active=d.active;
  }
  for(const k of ['uid','iban','contactPerson','logo','logoPosition','companyPosition','font','fontSize','email','phone','contact','responsible'])if(Object.hasOwn(d,k)){
   const v=d[k];payrollRequire(typeof v==='string'||typeof v==='number','Campo da empresa inválido.');
   if(k==='logo')payrollRequire(!v||(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<=420000),'Usa um logótipo PNG ou JPEG até 300 KB.');
   else payrollRequire(String(v).length<=240,'Campo da empresa demasiado extenso.');
   state.company[k]=v;
  } break;}
 case 'year':{
  const year=String(b.year);payrollRequire(/^(19|20)\d\d$/.test(year),'Ano inválido.');
  state.years[year]={...payrollObject(b.data),year:Number(year)};break;}
 case 'employee':{
  const d={...payrollObject(b.data)},id=b.employeeId||crypto.randomUUID();
  const current=b.employeeId?payrollEmployee(state,id):null;
  for(const key of ['id','history','grossHistory','sequence','createdAt'])delete d[key];
  const effectiveFrom=d.effectiveFrom||d.startDate?.slice(0,7)||current?.effectiveFrom;
  payrollRequire(payrollMonth(effectiveFrom),'Indica o mês a partir do qual o contrato se aplica.');
  const base=current?payrollContract(current,effectiveFrom):null;
  const person={...base,...d,id,effectiveFrom};
  payrollRequire(typeof person.name==='string'&&person.name.trim().length>0&&person.name.length<=180,'Indica o nome do funcionário.');
  const history=current?.history||[];
  history.push({effectiveFrom,sequence:history.length+1,createdAt:now,data:person});
  const latest=[...history].sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.sequence-b.sequence).at(-1).data;
  state.employees[id]={...latest,history,grossHistory:current?.grossHistory||{},...(current?.archiveDocuments?{archiveDocuments:current.archiveDocuments}:{})};
  b.employeeId=id;break;}
 case 'history':{
  const person=payrollEmployee(state,b.employeeId);
  payrollRequire(payrollMonth(b.month)&&payrollCents(b.grossCents)&&typeof b.source==='string'&&b.source.trim().length>0,'Indica o mês, o bruto comprovado e o documento de origem.');
  person.grossHistory[b.month]={grossCents:b.grossCents,source:b.source.trim().slice(0,240),recordedAt:now};
  payrollRefreshCases(state,b.employeeId);break;}
 case 'case':{
  payrollEmployee(state,b.employeeId);const d=payrollObject(b.data),id=b.caseId||crypto.randomUUID();
  if(b.caseId)payrollRequire(payrollIdentifier(id)&&state.cases[id]?.employeeId===b.employeeId,'Processo desconhecido.',404);
  payrollRequire(['Krankheit','Unfall'].includes(d.type)&&payrollDate(d.start)&&(!d.end||(payrollDate(d.end)&&d.end>=d.start)),'Verifica o tipo e as datas da baixa.');
  payrollRequire(Number.isFinite(d.incapacity)&&d.incapacity>0&&d.incapacity<=100,'A incapacidade deve estar entre 0 e 100%.');
  payrollRequire(d.waitDays==null||(Number.isSafeInteger(d.waitDays)&&d.waitDays>=0&&d.waitDays<=730),'Wartefrist inválida.');
  payrollRequire(d.dailyBenefitCents==null||payrollCents(d.dailyBenefitCents),'Taggeld inválido.');
  if(d.firstBenefitDate)payrollRequire(payrollDate(d.firstBenefitDate),'Primeiro dia coberto inválido.');
  if(d.payer)payrollRequire(['insurer','employer'].includes(d.payer),'Entidade pagadora desconhecida.');
  state.cases[id]={...d,id,employeeId:b.employeeId,updatedAt:now,journal:payrollLookback(state,b.employeeId,d.start)};
  b.caseId=id;break;}
 case 'calculate':case 'validate':
  payrollRequire(!/^sauberlux(?:\s|$)/i.test(String(ctx.companyBase.name).trim()),'Os ordenados da Sauberlux são processados no Taskio.',409);
  await payrollVersion(state,b,ctx.companyBase,ctx.bucket,ctx.scope,now);break;
 case 'certificateClose':{
  const year=String(b.year),employee=payrollEmployee(state,b.employeeId);
  payrollRequire(['2025','2026'].includes(year)&&b.confirmSimple===true,'Confirma o âmbito do fecho anual.');
  payrollRequire(payrollDate(b.from)&&payrollDate(b.to)&&b.from<=b.to&&b.from.startsWith(year)&&b.to.startsWith(year),'Período do certificado inválido.');
  payrollRequire(payrollDate(b.issuedOn)&&b.issuedOn>=b.to&&b.issuedOn<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date(now)),'Data de emissão inválida.');
  for(const field of ['place','signer'])payrollRequire(typeof b[field]==='string'&&b[field].trim()&&b[field].length<=180,'Indica a localidade e o responsável pelo certificado.');
  const first=b.from.slice(0,7),last=b.to.slice(0,7);
  const contractStart=payrollContract(employee,first)?.startDate,contractEnd=payrollContract(employee,last)?.endDate;
  payrollRequire(payrollDate(contractStart),'Indica a data de início do contrato.');
  const expectedFrom=contractStart>year+'-01-01'?contractStart:year+'-01-01';
  const expectedTo=contractEnd&&contractEnd<year+'-12-31'?contractEnd:year+'-12-31';
  payrollRequire(b.from===expectedFrom&&b.to===expectedTo,'As datas do certificado têm de cobrir todo o vínculo no ano.');
  const company={...ctx.companyBase,...state.company},currentPerson={...employee};
  delete currentPerson.history;delete currentPerson.grossHistory;
  payrollRequire(currentPerson.name&&currentPerson.address&&payrollDate(currentPerson.birthDate)&&/^756\d{10}$/.test(String(currentPerson.ahv||'').replace(/[ .-]/g,'')),'Confere o nome, a morada, a data de nascimento e o número AHV do funcionário.');
  payrollRequire(['name','street','postcode','town','phone','contactPerson'].every(k=>String(company[k]||'').trim()),'Confere a morada, o telefone e o responsável da empresa.');
  const simpleCodes=['monthly','hourly','overtime','vacation','holiday','absence','sickPay','accidentPay','ktg','uvg','family','thirteenth','advance'];
  const ids=[];
  for(let m=1;m<=12;m++){
   const month=year+'-'+String(m).padStart(2,'0'),latest=state.runs[b.employeeId+'@'+month]?.at(-1);
   if(month<first||month>last){payrollRequire(!latest,'Existem folhas fora do período do certificado.');continue;}
   payrollRequire(latest?.status==='validated','Falta validar a folha de '+month+'.');
   payrollRequire(latest.result.lines.every(l=>simpleCodes.includes(l.code)||l.amountCents===0)&&!(latest.result.benefits||[]).some(c=>c.payer==='insurer'&&c.days!==0),'A folha de '+month+' requer preenchimento individual do Lohnausweis.');
   ids.push(latest.id);
  }
  payrollRequire(Array.isArray(b.revisionIds)&&b.revisionIds.length===ids.length&&ids.every((id,i)=>id===b.revisionIds[i]),'As folhas do ano mudaram. Revê o certificado.',409);
  state.certificates??={};
  const versions=state.certificates[b.employeeId+'@'+year]??=[];
  const existing=versions.at(-1);
  if(existing?.status==='validated')existing.status='requiresReview';
  versions.push({id:crypto.randomUUID(),version:versions.length+1,status:'validated',employeeId:b.employeeId,year:Number(year),from:b.from,to:b.to,issuedOn:b.issuedOn,place:b.place.trim(),signer:b.signer.trim(),confirmSimple:true,revisionIds:ids,employee:currentPerson,company,createdAt:now});break;}
 case 'payment':{
  payrollRequire(payrollMonth(b.month)&&typeof b.label==='string'&&payrollCents(b.amountCents)&&b.amountCents>0,'Pagamento inválido.');
  const row=payrollCostRows(state,b.month,b.month).find(c=>c.label===b.label);
  payrollRequire(row&&b.amountCents<=row.pendingCents,'O valor excede a contribuição em aberto.');
  payrollRequire(typeof b.reference==='string'&&b.reference.trim(),'Indica a referência do pagamento.');
  state.payments.push({id:crypto.randomUUID(),month:b.month,label:b.label,amountCents:b.amountCents,reference:b.reference.trim().slice(0,240),date:now});break;}
 case 'taxTable':{
  const year=Number(b.year),canton=b.canton;
  payrollRequire(Number.isInteger(year)&&year>=1900&&year<=2099&&typeof canton==='string'&&/^[A-Z]{2}$/.test(canton),'Ano ou cantão inválido.');
  await payrollStoreTax(state,ctx,year,canton,()=>payrollFetchTaxTable(year,canton));break;}
 default:payrollRequire(false,'Operação salarial desconhecida.');
 }
}
async function payrollBytes(request,max) {
 const len=request.headers.get('content-length');
 payrollRequire(!len||Number(len)<=max,'O ficheiro ou pedido excede o limite.',413);
 const reader=request.body?.getReader();
 payrollRequire(reader,'O pedido está vazio.');
 const chunks=[];let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>max){await reader.cancel();payrollRequire(false,'O ficheiro ou pedido excede o limite.',413);}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes;
}
async function payrollKnownCompany(bucket,prefix,id){
 const office=await bucket.get(prefix+'office/state.json');
 const s=office?await office.json():null,local=s?.clients&&Object.hasOwn(s.clients,id)?s.clients[id]:null;
 const rav=(!local?.name)?await (await bucket.get(prefix+'clients/'+id))?.json():null;
 payrollRequire(local||rav&&!rav.deleted,'Cliente desconhecido.',404);
 const c={...rav?.profile,name:rav?.name,...local};
 return Object.fromEntries(['id','name','street','postcode','town','phone','email'].map(field=>[field,field==='id'?id:c[field]||'']));
}
async function payrollCompanies(bucket,prefix){
 const target=prefix+'payroll/companies/',companies=new Map();
 let cursor;
 do{
  const page=await bucket.list({prefix:target,delimiter:'/',cursor});
  const directoryIds=(page.delimitedPrefixes||[]).map(path=>path.slice(target.length,-1));
  // Local storage adapters may return state files in a flat listing.
  for(const {key} of page.objects||[]){
   const [id,tail,...rest]=key.slice(target.length).split('/');
   if(tail==='state.json'&&!rest.length)directoryIds.push(id);
  }
  for(const id of new Set(directoryIds)){
   if(!payrollIdentifier(id)||companies.has(id))continue;
   const entry=await bucket.head(target+id+'/state.json');
   if(entry)companies.set(id,entry.customMetadata?.accountingStatus==='inactive');
  }
  cursor=page.truncated?page.cursor:null;
 }while(cursor);
 return {companyIds:[...companies.keys()],inactiveCompanyIds:[...companies].filter(([,inactive])=>inactive).map(([id])=>id)};
}
async function payrollRoute(req,bucket,prefix,path) {
 const base='/escritorio/payroll',parts=path.slice(base.length).split('/').slice(1);
 if(path===base&&req.method==='GET')return json(await payrollCompanies(bucket,prefix));
 const [companyId,group,item,operation]=parts;
 if(!payrollIdentifier(companyId)||parts.length>4)return json({},404);
 const scope=prefix+'payroll/companies/'+companyId+'/',key=scope+'state.json',url=new URL(req.url);
 let orphan='';
 try{
  const companyBase=await payrollKnownCompany(bucket,prefix,companyId);
  const stored=await bucket.get(key),rev=stored?.etag||'',old=stored?await stored.text():null;
  const state=old?JSON.parse(old):payrollNewState();
  const response=()=>({...state,company:{...companyBase,...state.company}});
  if(req.method==='GET'){
   if(parts.length===1){
    const registry=await bucket.get(prefix+'payroll-integrations/taskio.json');
    const taskioLinked=registry?!!(await registry.json()).links?.[companyId]:false;
    return json({state:response(),rev,taskioLinked});
   }
   if(group==='costs'&&parts.length===2){
    const from=url.searchParams.get('from'),to=url.searchParams.get('to');
    payrollRequire(payrollMonth(from)&&payrollMonth(to)&&from<=to,'Período de consulta inválido.');
    return json({from,to,rows:payrollCostRows(state,from,to)});
   }
   if(group==='cases'&&operation==='journal'&&payrollIdentifier(item)&&state.cases[item])return json(state.cases[item].journal);
   if(group==='files'&&parts.length===3&&payrollIdentifier(item)){
    const attachment=state.attachments.find(a=>a.id===item);
    payrollRequire(attachment,'Anexo desconhecido.',404);
    const obj=await bucket.get(scope+'files/'+item)||await bucket.get(scope+'backups/files/'+item);
    payrollRequire(obj,'Ficheiro não encontrado.',404);
    return new Response(obj.body,{headers:{'Content-Type':attachment.mime,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(attachment.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
   }
   return json({},404);
  }
  const now=new Date().toISOString();let b;
  if(req.method==='PUT'&&group==='tax'&&parts.length===4){
   payrollRequire(stored,'Ativa a ficha da empresa antes do processamento.');
   payrollRequire(req.headers.get('If-Match')===rev,'A configuração mudou. Atualiza-a antes de importar.',409);
   const year=Number(item),canton=operation;
   payrollRequire(/^\d{4}$/.test(item)&&/^[A-Z]{2}$/.test(canton),'Ano ou cantão inválido.');
   await payrollStoreTax(state,{bucket,scope,now},year,canton,async file=>{
    const bytes=await payrollBytes(req,file[3]);
    payrollRequire(bytes.byteLength===file[3],'O tamanho do TXT não corresponde à tabela oficial.');
    return payrollImportTaxBytes(year,canton,bytes);
   });
   b={action:'taxTable',year,canton};
  }else if(req.method==='PUT'&&group==='files'&&parts.length===3){
   payrollRequire(req.headers.get('If-Match')===rev,'A ficha mudou. Atualiza-a antes de anexar.',409);
   payrollEmployee(state,item);
   const month=url.searchParams.get('month')||null,caseId=url.searchParams.get('caseId')||null;
   payrollRequire(!month||payrollMonth(month),'Período inválido.');
   payrollRequire(!caseId||payrollIdentifier(caseId)&&state.cases[caseId]?.employeeId===item,'Processo de baixa desconhecido.');
   const bytes=await payrollBytes(req,10*1024*1024);
   const mime=bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45?'application/pdf':
    bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':
    [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)?'image/png':null;
   payrollRequire(mime,'O anexo deve ser PDF, JPEG ou PNG.');
   const id=crypto.randomUUID(),name=(url.searchParams.get('name')||'Dokument').replace(/[\x00-\x1f\x7f]/g,'').slice(0,240),fileKey=scope+'files/'+id;
   payrollRequire(await bucket.put(fileKey,bytes,{onlyIf:{etagDoesNotMatch:'*'}}),'Repete o envio do anexo.',409);
   orphan=fileKey;
   payrollRequire(await bucket.put(scope+'backups/files/'+id,bytes,{onlyIf:{etagDoesNotMatch:'*'}}),'Não foi possível proteger o anexo.',503);
   state.attachments.push({id,name,employeeId:item,caseId,month,mime,bytes:bytes.byteLength,date:now});
   b={action:'attachment',employeeId:item,month,caseId};
  }else if(req.method==='POST'&&parts.length===1){
   const bytes=await payrollBytes(req,2*1024*1024);
   try{b=JSON.parse(new TextDecoder().decode(bytes));}catch{payrollRequire(false,'Pedido JSON inválido.');}
   payrollObject(b);payrollRequire(b.rev===rev,'Os dados foram alterados. Atualiza e volta a tentar.',409);
   payrollRequire(stored||b.action==='company','Ativa a ficha da empresa antes do processamento.');
   await payrollChange(state,b,{bucket,scope,companyBase,now});
  }else return json({},405);
  state.audit.push({at:now,actor:decodeURIComponent(prefix.slice(0,-1)),action:b.action,employeeId:b.employeeId||null,caseId:b.caseId||null,month:b.month||null,previousRevision:rev});
  const serialized=JSON.stringify(state);
  payrollRequire(serialized.length<=24*1024*1024,'O histórico excede o limite por empresa.',413);
  if(stored)await bucket.put(scope+'backups/'+rev+'.json',old,{onlyIf:{etagDoesNotMatch:'*'}});
  const updated=await bucket.put(key,serialized,{
   onlyIf:stored?{etagMatches:rev}:{etagDoesNotMatch:'*'},
   customMetadata:{...stored?.customMetadata,accountingStatus:state.company.active===false?'inactive':'active'}
  });
  if(!updated&&orphan){await bucket.delete(orphan);await bucket.delete(scope+'backups/files/'+orphan.slice((scope+'files/').length));orphan='';}
  payrollRequire(updated,'Outra sessão gravou primeiro. Atualiza e volta a tentar.',409);
  orphan='';
  return json({state:response(),rev:updated.etag});
 }catch(e){
  // After an ambiguous storage error the binary is retained. Metadata is the
  // only way to discover or download files; a committed reference stays valid.
  if(e.payrollStatus)return json({error:e.message},e.payrollStatus);
  if(/^(Quellensteuer|ESTV|Tabela|Tabelle)/.test(e.message||''))return json({error:e.message},422);
  throw e;
 }
}
