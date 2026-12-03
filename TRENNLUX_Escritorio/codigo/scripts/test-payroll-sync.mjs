import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const records=new Map();let version=0;
const bucket={
 async get(key){return records.get(key)},
 async put(key,value,{onlyIf}={}){
  const old=records.get(key);
  if(onlyIf?.etagMatches&&old?.etag!==onlyIf.etagMatches || onlyIf?.etagDoesNotMatch==='*'&&old)return null;
  const obj={etag:String(++version),json:async()=>JSON.parse(value),text:async()=>value,body:value};records.set(key,obj);return obj;
 }
};
const origin='https://office.example';
const call=(path,body,user='owner')=>worker.fetch(new Request(origin+'/escritorio/taskio'+path,{
 method:body?'POST':'GET',headers:{Origin:origin,'oai-authenticated-user-id':user,'X-RAV-Write':'1'},body:body?JSON.stringify(body):undefined
}),{BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'});
const tenant=crypto.randomUUID(),remoteId=crypto.randomUUID(),token='a'.repeat(64),employeeId=crypto.randomUUID();
await bucket.put('owner/payroll/companies/company/state.json',JSON.stringify({employees:{[employeeId]:{id:employeeId}}}));
await bucket.put('owner/payroll/companies/second/state.json','{}');
const original=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
 assert.equal(new URL(url).hostname,'dmmirwsxbvsyxcpioeqp.supabase.co');
 assert.equal(options.headers['x-taskio-payroll'],token);
 return Response.json({period:JSON.parse(options.body).p_period,company:{id:tenant,name:'Test'},employees:[{id:remoteId,name:'Test',minutes:135,extraMinutes:15,vacations:[],absences:[]}]});
};
try{
 assert.equal((await call('/company',null,'other')).status,404);
 const payload={action:'link',tenant,token,rev:''};
 assert.equal((await call('/company',payload)).status,200);
 const info=await (await call('/company')).json();
 assert(!JSON.stringify(info).includes(token));
 assert.equal((await call('/second',{...payload,rev:info.rev})).status,409);
 assert.equal((await call('/company',payload)).status,409);
 assert.equal((await (await call('?tenant='+tenant)).json()).companyId,'company');
 const period='2026-10',query='/company?period='+period+'&employee='+employeeId;
 assert((await (await call(query)).json()).needsMapping);
 assert.equal((await call('/company',{action:'map',employeeId,remoteId,period,rev:info.rev})).status,200);
 const first=await (await call(query)).json();assert.equal(first.hours,2.25);assert.deepEqual(first,await (await call(query)).json());
 assert.equal((await call(query,null,'other')).status,404);
 const {rev}=await (await call('/company')).json();
 assert.equal((await call('/company',{action:'unlink',rev})).status,200);
 assert.equal((await (await call(query)).json()).connected,false);
}finally{globalThis.fetch=original}
console.log('Ligação, isolamento, concorrência, associação, substituição das horas e revogação verificados com exportação simulada.');
