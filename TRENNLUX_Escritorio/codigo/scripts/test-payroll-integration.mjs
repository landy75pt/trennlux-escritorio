import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import worker from '../dist/server/index.js';
const db=new Map();
const bucket={
 async list({prefix}){return {objects:[...db.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}},
 async get(k){return db.get(k)},
 async head(k){return db.get(k)},
 async put(k,value,{onlyIf}={}){
  const previous=db.get(k);
  if(onlyIf?.etagMatches&&previous?.etag!==onlyIf.etagMatches || onlyIf?.etagDoesNotMatch==='*'&&previous)return null;
  const row={etag:crypto.randomUUID(),text:async()=>value,json:async()=>JSON.parse(value),body:value};db.set(k,row);return row;
 }
};
const env={BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'},origin='https://office.example';
function request(path,body,user='test'){
 return worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'X-RAV-Write':'1','oai-authenticated-user-id':user},body:body?JSON.stringify(body):undefined}),env);
}
const html=await (await request('/escritorio')).text();
assert(!html.includes('/*PAYROLL_UI*/'));
const script=html.match(/<script>([\s\S]*?)<\/script>/);
assert(script);
new Script(script[1]);
for(const feature of ['payView','payImportTaskio','payrollDocModel','Contabilidade','Custos com o Pessoal']) assert(html.includes(feature));
const official=await request('/escritorio/form11.pdf');assert.equal(official.headers.get('Content-Type'),'application/pdf');
assert.equal(Buffer.from(await official.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
const create=await request('/escritorio/api',{action:'client',rev:'',name:'Buchhaltungstest'});
assert.equal(create.status,200);
const {state}=await (await request('/escritorio/api')).json();
const id=Object.keys(state.clients)[0],path='/escritorio/payroll/'+id;
assert.equal((await request(path,{action:'company',rev:'',data:{uid:''}})).status,200);
assert.deepEqual((await (await request('/escritorio/payroll')).json()).companyIds,[id]);
const csv=await request('/escritorio/payroll-export/'+id+'?from=2026-10&to=2026-12');
assert.equal(csv.status,200);assert((await csv.text()).includes('Arbeitgeber CHF'));
assert.equal((await request(path,null,'another-user')).status,404);
assert.equal((await request(path,null,'')).status,401);
const gate=await worker.fetch(new Request(origin+path,{method:'POST',headers:{'oai-authenticated-user-id':'test'}}),env);
assert.equal(gate.status,403);
console.log('Integração compilada: JavaScript da página, formulário ESTV, empresa realçada no menu, CSV e controlo de acesso verificados.');
