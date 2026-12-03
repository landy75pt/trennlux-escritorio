import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const lib={Uint8Array,ArrayBuffer,Date};vm.runInNewContext(fs.readFileSync('src/vendor/pdf-lib.min.js','utf8'),lib);
const doc=await lib.PDFLib.PDFDocument.create();
for(let n=0;n<3;n++){
 const page=doc.addPage();
 for(const [x,y,text] of [[20,740,'Data'],[120,740,'Descricao'],[360,740,'Debito'],[450,740,'Credito'],
 [20,690,'01.11.2026'],[120,690,'Diesel'],[360,690,(n+10)+'.50']])page.drawText(text,{x,y,size:11});
}
const data=await doc.save(),rows=new Map();
const bucket={
 async head(k){return rows.get(k)},async get(k){return rows.get(k)},async delete(k){rows.delete(k)},
 async put(k,body,{onlyIf}={}){const prev=rows.get(k);if(onlyIf?.etagMatches&&onlyIf.etagMatches!==prev?.etag||onlyIf?.etagDoesNotMatch==='*'&&prev)return null;
  const bytes=Buffer.from(await new Response(body).arrayBuffer());const obj={etag:crypto.randomUUID(),body:bytes,size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer,json:async()=>JSON.parse(bytes),text:async()=>bytes.toString()};rows.set(k,obj);return obj}
};
await bucket.put('test/office/state.json',JSON.stringify({clients:{co:{name:'Trennlux GmbH'}}}));
await bucket.put('test/payroll/companies/co/state.json','{}');
const base='https://site.test/escritorio/express/co/',env={BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'};
let id='',rev='',lifetime=[];
async function call(action,b={}){
 const r=await worker.fetch(new Request(base+'api'+(id?'?project='+id:''),{method:'POST',headers:{'oai-authenticated-user-id':'test',Origin:'https://site.test','X-RAV-Write':'1'},body:JSON.stringify({action,rev,...b})}),env,{waitUntil:p=>lifetime.push(p)});
 const out=await r.json();assert.equal(r.status,200,out.error);rev=out.rev;return out.project;
}
id=(await call('new',{name:'Server',bank:'Bank',currency:'CHF',year:2026})).id;
await bucket.put('test/express/co/'+id+'/files/statement',data);await call('attach',{file:'statement',name:'Original.pdf'});
assert.equal((await call('start')).job.state,'queued');
// No more browser/API requests. Inspect only the persisted ledger after the
// hosting runtime finishes the independently registered execution.
await Promise.all(lifetime);
const p=(await (await bucket.get('test/express/co/ledger.json')).json()).projects[id];
assert.equal(p.job.state,'done');assert.deepEqual(p.rows.map(r=>r.cents),[1050,1150,1250]);assert(p.rows.every(r=>r.soll==='4650'));
console.log('PDF digital lido no servidor após a resposta e sem pedidos do cliente.');
