// The office never sends its session, medical records or pay amounts to Taskio.
const payrollTaskioRpc = 'https://dmmirwsxbvsyxcpioeqp.supabase.co/rest/v1/rpc/payroll_period_snapshot';
const payrollTaskioPublicKey = 'sb_publishable_9QgIAMKtvugjULV00Ld3Hg_PB30RWN7';
const payrollExternalId = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
async function payrollTaskioExport(token, tenant, period) {
 if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Error('Mês inválido.');
 const response=await fetch(payrollTaskioRpc,{
  method:'POST',headers:{apikey:payrollTaskioPublicKey,'Content-Type':'application/json','x-taskio-payroll':token},
  body:JSON.stringify({p_period:period}),redirect:'manual'
 });
 if (!response.ok) throw Error('O Taskio não disponibilizou os dados. Verifica a ligação e as permissões.');
 if(!response.headers.get('content-type')?.includes('json'))throw Error('Resposta inesperada do serviço de horas do Taskio.');
 const data=await response.json();
 if(data.conflict)throw Error('As horas do Taskio divergem entre a folha mensal e os serviços registados.');
 if (data.company?.id !== tenant || data.period !== period || !Array.isArray(data.employees))
  throw Error('A empresa ou o período devolvido pelo Taskio não corresponde à ligação.');
 const ids=new Set();
 for (const row of data.employees) {
  if (!payrollExternalId(row.id) || ids.has(row.id) || !Number.isSafeInteger(row.minutes) || row.minutes<0 || !Array.isArray(row.vacations) || !Array.isArray(row.absences))
   throw Error('O Taskio devolveu registos incompletos.');
  ids.add(row.id);
 }
 return data;
}
async function payrollTaskioRoute(req,bucket,prefix,path) {
 const companyId = path.split('/')[3], url=new URL(req.url);
 const key=prefix+'payroll-integrations/taskio.json';
 const obj=await bucket.get(key), registry=obj?await obj.json():{links:{},audit:[]};
 if(path==='/escritorio/taskio' && req.method==='GET'){
  const tenant=url.searchParams.get('tenant');
  return json({companyId:Object.entries(registry.links).find(([,link])=>link.tenant===tenant)?.[0]||null});
 }
 if(!payrollIdentifier(companyId) || path!=='/escritorio/taskio/'+companyId)return json({},404);
 // A payroll company must already have been explicitly enabled for this client.
 const stateObject=await bucket.get(prefix+'payroll/companies/'+companyId+'/state.json');
 if(!stateObject)return json({},404);
 const link=registry.links[companyId];
 const period=url.searchParams.get('period');
 try{
  if(req.method==='GET'){
   if(!period || !link)return json({connected:!!link,tenant:link?.tenant||null,rev:obj?.etag||''});
   const remote=await payrollTaskioExport(link.token,link.tenant,period);
   if(url.searchParams.get('roster')==='1')return json({employees:remote.employees.map(({id,name,active})=>({id,name,active}))});
   const employeeId=url.searchParams.get('employee'), mapped=link.mappings[employeeId]||(employeeId?.startsWith('taskio-')?employeeId.slice(7):null);
   const people=remote.employees;
   if(url.searchParams.get('select')==='1')return json({options:people.map(p=>({id:p.id,name:p.name})),mapped,rev:obj.etag});
   if(!mapped)return json({connected:true,needsMapping:true});
   const person=people.find(p=>p.id===mapped);
   if(!person)return json({error:'Funcionário associado em falta na exportação do Taskio.'},422);
   return json({hours:person.minutes/60,minutes:person.minutes,extraMinutes:person.extraMinutes,absences:person.absences,vacations:person.vacations});
  }
  if(req.method!=='POST')return json({},405);
  const body=await req.json();
  if(body.rev!==(obj?.etag||''))return json({error:'A ligação mudou. Volta a abrir a configuração.'},409);
  if(body.action==='link'){
   if(!payrollExternalId(body.tenant)||!(/^[0-9a-f]{64}$/i.test(body.token)))return json({error:'Identificador ou chave de ligação inválidos.'},422);
   if(Object.entries(registry.links).some(([id,l])=>id!==companyId&&l.tenant===body.tenant) || (link&&link.tenant!==body.tenant))
    return json({error:'Já existe uma associação para uma destas empresas.'},409);
   await payrollTaskioExport(body.token,body.tenant,new Date().toISOString().slice(0,7));
   registry.links[companyId]={tenant:body.tenant,token:body.token,mappings:link?.mappings||{}};
  }else if(body.action==='unlink'){delete registry.links[companyId]}
  else if(body.action==='map'&&link){
   const state=await stateObject.json();
   const staff=Object.values(state.employees||{});
   if(!staff.some(p=>p.id===body.employeeId))return json({},404);
   const remote=await payrollTaskioExport(link.token,link.tenant,body.period);
   if(!remote.employees.some(p=>p.id===body.remoteId) || Object.entries(link.mappings).some(([id,r])=>id!==body.employeeId&&r===body.remoteId))
    return json({error:'Funcionário indisponível para esta associação.'},422);
   link.mappings[body.employeeId]=body.remoteId;
  }else return json({},422);
  registry.audit.push({action:body.action,companyId,employeeId:body.employeeId||null,remoteId:body.remoteId||null,date:new Date().toISOString()});
  const saved=await bucket.put(key,JSON.stringify(registry),{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:'*'}});
  return saved?json({ok:true}):json({error:'Alteração simultânea. Volta a abrir a configuração.'},409);
 }catch(e){return json({error:e.name==='TimeoutError'?'O Taskio demorou a responder. Tenta novamente.':e.message},422)}
}

async function payrollSourceForRun(bucket,scope,company,employee,month){
 const suffix='payroll/companies/'+company+'/';
 payrollRequire(scope.endsWith(suffix),'Empresa inválida.');
 const registry=await bucket.get(scope.slice(0,-suffix.length)+'payroll-integrations/taskio.json');
 const link=registry&&(await registry.json()).links[company];
 const external=link?.mappings[employee]||(link&&employee.startsWith('taskio-')?employee.slice(7):null);
 if(!external)return null;
 let remote;
 try{remote=await payrollTaskioExport(link.token,link.tenant,month)}
 catch(e){payrollRequire(false,e.message,409)}
 const row=remote.employees.find(p=>p.id===external);
 payrollRequire(row,'Funcionário associado em falta no Taskio.',409);
 const leaves=entries=>entries.map(({id,kind,start,end,percent})=>({id,kind,start,end,percent})).sort((a,b)=>a.id.localeCompare(b.id));
 return {tenant:link.tenant,employee:external,minutes:row.minutes,extraMinutes:row.extraMinutes??0,vacations:leaves(row.vacations),absences:leaves(row.absences)};
}

// An owner can redeem an operator-provisioned connection without copying a bearer into the browser.
async function payrollTaskioPair(req,bucket,prefix,user,env){
 let provision;
 try{provision=JSON.parse(env.PAYROLL_TASKIO_PAIR||'null')}catch{return json({},503)}
 if(!provision || provision.ownerEmail!==req.headers.get('oai-authenticated-user-email')?.toLowerCase() || !(Date.parse(provision.expires)>Date.now()))return json({error:'Não existe uma ligação pendente para este titular.'},404);
 const body=await req.json(),company=body.companyId;
 if(!payrollIdentifier(company))return json({},422);
 const directory=await payrollKnownCompany(bucket,prefix,company);
 if(directory.name!==provision.officeName)return json({error:'A empresa escolhida difere da ficha autorizada.'},409);
 const path='/escritorio/taskio/'+company,status=await payrollTaskioRoute(new Request(new URL(path,req.url)),bucket,prefix,path);
 if(!status.ok)return status;
 const existing=await status.json();
 if(existing.connected)return existing.tenant===provision.tenant?json({ok:true}):json({error:'Existe outra associação.'},409);
 const remote=await payrollTaskioExport(provision.token,provision.tenant,new Date().toISOString().slice(0,7));
 const key=prefix+'payroll-integrations/pair/'+provision.id;
 if(await bucket.head(key))return json({error:'Esta associação já foi utilizada.'},409);
 const result=await payrollTaskioRoute(new Request(new URL(path,req.url),{method:'POST',body:JSON.stringify({action:'link',tenant:remote.company.id,token:provision.token,rev:existing.rev})}),bucket,prefix,path);
 if(result.ok)await bucket.put(key,'used',{onlyIf:{etagDoesNotMatch:'*'}});
 return result;
}
