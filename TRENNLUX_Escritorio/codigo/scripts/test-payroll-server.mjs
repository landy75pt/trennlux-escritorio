import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const sync=await readFile(new URL('../src/payroll-sync.js',import.meta.url),'utf8');
const code=sync+await readFile(new URL('../src/payroll-server.js',import.meta.url),'utf8');
const map=new Map(); let serial=0;
const bucket={
 async put(k,v,{onlyIf,customMetadata}={}){
  const prev=map.get(k);
  if(onlyIf?.etagMatches&&prev?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&prev)return null;
  const obj={customMetadata,etag:String(++serial),body:v,text:async()=>v,json:async()=>JSON.parse(v)};map.set(k,obj);return obj;
 },
 async get(k){return map.get(k);},async head(k){return map.get(k);},async delete(k){map.delete(k);},
 async list({prefix}){return {objects:[...map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))};}
};
const sandbox={crypto:webcrypto,URL,TextEncoder,TextDecoder,Response,Request,Date,console,Uint8Array,
 idOK:id=>/^[a-zA-Z0-9-]{1,80}$/.test(id),json:(value,status=200)=>Response.json(value,{status}),
 payrollCalculate:({input,period})=>({period,grossCents:input.gross,validatable:true,issues:[],costs:[{label:'AHV',employeeCents:50,employerCents:50,totalCents:100}]})};
const route=vm.runInNewContext(code+';payrollRoute',sandbox);
await bucket.put('owner/office/state.json',JSON.stringify({clients:{A:{id:'A',name:'Arbeitgeber A'},B:{id:'B',name:'Arbeitgeber B'}}}));
const call=async(path,{body,method,headers={},user='owner'}={})=>{
 const req=new Request('https://example.test/escritorio/payroll'+path,{method:method||(body?'POST':'GET'),headers,body:body instanceof Uint8Array?body:body?JSON.stringify(body):null});
 return route(req,bucket,user+'/',new URL(req.url).pathname);
};
async function read(path){const r=await call(path);assert.equal(r.status,200);return r.json();}
async function change(b,company='A'){
 const rev=(await read('/'+company)).rev;
 const res=await call('/'+company,{body:{...b,rev}});const data=await res.json();assert.equal(res.status,200,data.error);
 return data.state;
}
assert.equal((await call('/A',{user:'other-user'})).status,404);
await change({action:'company',data:{uid:'CHE-Test'}});
assert.deepEqual((await read('')).companyIds,['A']);
assert.deepEqual((await read('')).inactiveCompanyIds,[]);
await change({action:'company',data:{active:false}});
await change({action:'company',data:{uid:'CHE-Test'}});
assert.deepEqual((await read('')).inactiveCompanyIds,['A']);
assert.equal((await read('/A')).state.company.active,false);
await change({action:'company',data:{active:true}});
assert.deepEqual((await read('')).inactiveCompanyIds,[]);
const old=(await read('/A')).rev;
let state=await change({action:'employee',data:{name:'Mitarbeiter',effectiveFrom:'2024-01',salaryType:'hourly'}});
const person=Object.keys(state.employees)[0];
assert.equal((await call('/A',{body:{action:'employee',rev:old,data:{}}})).status,409);
await change({action:'year',year:2025,data:{salaryCount:12}});
await change({action:'employee',employeeId:person,data:{name:'Später',effectiveFrom:'2026-01'}});
await change({action:'case',employeeId:person,data:{type:'Krankheit',incapacity:50,start:'2025-12-02',waitDays:30,dailyBenefitCents:6000}});
for(let n=0;n<12;n++){const month=new Date(Date.UTC(2024,11+n,1)).toISOString().slice(0,7);state=await change({action:'history',employeeId:person,month,grossCents:10001+n,source:'Testbeleg'});}
let claim=Object.values(state.cases)[0];assert.equal(claim.journal.complete,true);assert.equal(claim.journal.totalCents,120078);
assert.equal(claim.journal.averageCents,10007);
let run=(await change({action:'calculate',month:'2025-01',employeeId:person,data:{gross:123}})).runs[person+'@2025-01'][0];
assert.equal(run.employee.name,'Mitarbeiter');assert.equal(run.company.name,'Arbeitgeber A');
await change({action:'validate',employeeId:person,month:'2025-01'});
await change({action:'payment',month:'2025-01',label:'AHV',amountCents:25,reference:'Beleg'});
assert.equal((await read('/A/costs?from=2025-01&to=2025-12')).rows[0].pendingCents,75);
const invalid=await call('/A',{body:{action:'payment',month:'2025-01',label:'AHV',amountCents:76,reference:'Beleg',rev:(await read('/A')).rev}});assert.equal(invalid.status,422);
await change({action:'company',data:{}},'B');
const foreign=await call('/B',{body:{rev:(await read('/B')).rev,action:'case',employeeId:person,data:{}}});assert.equal(foreign.status,404);
const file=Uint8Array.from([37,80,68,70,45,49,46,55]);
const uploaded=await call('/A/files/'+person+'?month=2025-12&name=Beleg.pdf&caseId='+claim.id,{method:'PUT',headers:{'If-Match':(await read('/A')).rev},body:file});
assert.equal(uploaded.status,200);const doc=(await uploaded.json()).state.attachments[0];assert.equal(doc.caseId,claim.id);
assert.equal((await call('/A/files/'+doc.id)).status,200);
await bucket.delete('owner/payroll/companies/A/files/'+doc.id);
assert.deepEqual(new Uint8Array(await (await call('/A/files/'+doc.id)).arrayBuffer()),file);
assert.equal((await call('/B/files/'+doc.id)).status,404);
await change({action:'calculate',month:'2025-02',employeeId:person,data:{gross:134}});await change({action:'validate',employeeId:person,month:'2025-02'});
await change({action:'calculate',month:'2025-01',employeeId:person,data:{gross:133}});state=await change({action:'validate',employeeId:person,month:'2025-01'});
assert.equal(state.runs[person+'@2025-01'].length,2);assert.equal(state.runs[person+'@2025-02'][0].status,'requiresReview');
assert([...map.keys()].some(k=>k.startsWith('owner/payroll/companies/A/backups/')));
console.log('Passed: payroll company isolation, attachment isolation, CAS, journal, payments, revisions, backups and historical contract.');
const benefits=vm.runInNewContext('payrollBenefits',sandbox);
function periodBenefit(claim,month,input={}){return benefits({cases:{c:{id:'c',employeeId:'e',...claim}}},'e',month,input);}
const claimInput={type:'Unfall',start:'2024-02-25',end:'2024-03-02',dailyBenefitCents:4500,payer:'employer',incapacity:50};
assert.equal(periodBenefit(claimInput,'2024-02').prepared.uvgCents,9000);
assert.equal(periodBenefit(claimInput,'2024-03').prepared.uvgCents,9000);
assert.equal(periodBenefit({...claimInput,payer:'insurer'},'2024-03').prepared.uvgCents,0);
const ktg={...claimInput,type:'Krankheit',waitDays:30,start:'2024-01-28',end:'2024-02-29'};
assert.equal(periodBenefit(ktg,'2024-02').prepared.ktgCents,13500);
assert.equal(periodBenefit(ktg,'2024-02',{benefitOverride:true,benefitReference:'Abrechnung',ktgCents:13000}).prepared.ktgCents,13000);
assert(periodBenefit(ktg,'2024-02',{benefitOverride:true,ktgCents:13000}).issues.length);
console.log('Passed: leap-year KTG/UVG, direct insurer payments, waiting period and documented corrections.');
sandbox.payrollCalculate=({input,period})=>({period,grossCents:input.gross,validatable:true,issues:[],costs:[],lines:[{code:'monthly',amountCents:input.gross}]});
await bucket.put('owner/office/state.json',JSON.stringify({clients:{C:{id:'C',name:'Test GmbH',street:'Teststrasse 1',postcode:'8000',town:'Zürich',phone:'Testtelefon'}}}));
await change({action:'company',data:{contactPerson:'Testperson'}},'C');
state=await change({action:'employee',data:{name:'Testperson',effectiveFrom:'2025-01',startDate:'2025-01-02',endDate:'2025-01-20',address:'Testadresse',birthDate:'1990-01-01',ahv:'756.0000.0000.00'}},'C');
const emp=Object.keys(state.employees)[0];
await change({action:'year',year:2025,data:{salaryCount:12}},'C');
await change({action:'calculate',employeeId:emp,month:'2025-01',data:{gross:455}},'C');
state=await change({action:'validate',employeeId:emp,month:'2025-01'},'C');
const certificate={action:'certificateClose',employeeId:emp,year:2025,signer:'Testperson',place:'Zürich',from:'2025-01-02',to:'2025-01-20',issuedOn:'2025-01-25',confirmSimple:true,revisionIds:[state.runs[emp+'@2025-01'][0].id]};
assert.equal((await call('/C',{body:{...certificate,to:'2025-01-19',rev:(await read('/C')).rev}})).status,422);
state=await change(certificate,'C');assert.equal(state.certificates[emp+'@2025'][0].status,'validated');
await change({action:'calculate',employeeId:emp,month:'2025-01',data:{gross:460}},'C');
state=await change({action:'validate',employeeId:emp,month:'2025-01'},'C');
assert.equal(state.certificates[emp+'@2025'][0].status,'requiresReview');
console.log('Passed: annual certificate completeness, company snapshot and invalidation after correction.');
