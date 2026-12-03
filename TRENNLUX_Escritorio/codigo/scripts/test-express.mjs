import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import worker from '../dist/server/index.js';
const domain=readFileSync('src/express/domain.js','utf8');
const reader=readFileSync('src/express/reader.js','utf8');
const {exReadPage,exLayout,exSuggest,exNewCompany,exSummary}=vm.runInNewContext(domain+reader+';({exReadPage,exLayout,exSuggest,exNewCompany,exSummary})',{crypto:webcrypto});
const s=exNewCompany();
function suggest(description,direction){return exSuggest(s,{description,direction})}
for(const [label,direction,soll,haben] of [
 ['Diesel','out','4650','1020'],['Barbezug','out','1000','1020'],['Bareinzahlung','in','1020','1000'],
 ['Inhaber','in','1020','2260'],['Inhaber','out','2260','1020'],['Dienstleistung','in','1020','3400'],
 ['Rechnung 44','in','1020','1100']
]){
 const hit=suggest(label,direction);assert.equal(hit.soll,soll);assert.equal(hit.haben,haben);
}
assert.ok(suggest('Rechnung 44','in').classificationReview);
function line(y,pairs){return pairs.map(([x,t])=>({t,x,y,w:t.length*5,h:9}))}
const layout=exLayout([
 ...line(0,[[10,'Data'],[100,'Descrição'],[310,'Débito'],[410,'Crédito'],[510,'Saldo']]),
 ...line(15,[[10,'Saldo inicial'],[510,"1'000.00"]]),
 ...line(30,[[10,'01.11.2026'],[100,'Diesel Ref: A723'],[310,'50.00'],[510,'950.00']]),
 ...line(50,[[10,'02.11.2026'],[100,'Inhaber'],[410,'200.00'],[510,"1'150.00"]]),
 ...line(75,[[10,'Saldo final'],[510,"1'150.00"]])
]);
const read=exReadPage(layout,2026);
assert.equal(read.rows.length,2);assert.equal(read.rows[0].cents,5000);assert.equal(read.rows[0].reference,'A723');assert.equal(read.rows[1].direction,'in');assert.equal(read.opening,100000);assert.equal(read.closing,115000);
const map=new Map();let sequence=0;
const bucket={
 async get(k){return map.get(k)},async head(k){return map.get(k)},
 async put(k,body,{onlyIf}={}){const prev=map.get(k);if(onlyIf?.etagMatches&&prev?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&prev)return null;
  const bytes=Buffer.from(await new Response(body).arrayBuffer()),o={etag:String(++sequence),body:bytes,text:async()=>bytes.toString(),json:async()=>JSON.parse(bytes.toString())};map.set(k,o);return o}
};
await bucket.put('user/office/state.json',JSON.stringify({clients:{A:{name:'A'},B:{name:'B'}}}));
for(const id of ['A','B'])await bucket.put('user/payroll/companies/'+id+'/state.json','{}');
const env={BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'},origin='https://site.test';
const base='/escritorio/express/';
async function request(path,method='GET',body,extra={}){
 const headers={Origin:origin,'X-RAV-Write':'1','oai-authenticated-user-id':'user',...extra};
 return worker.fetch(new Request(origin+base+path,{method,headers,body}),env);
}
let id='',rev='',company='A';
const query=()=>id?'?project='+id:'';
async function post(action,values={},status=200){
 const response=await request(company+'/api'+query(),'POST',JSON.stringify({rev,action,...values}));
 const d=await response.json();assert.equal(response.status,status,d.error);
 if(response.ok)rev=d.rev;return d;
}
const meta={name:'Anual',year:2026,bank:'Teste',currency:'CHF'};
const created=await post('new',meta);id=created.project.id;
await post('new',{...meta,name:' ANUAL '},409);
await post('bounds',{rev:'stale',opening:0,closing:0},409);
assert.equal((await request('B/api'+query())).status,404);
assert.equal((await request('A/api'+query(),'GET',undefined,{'oai-authenticated-user-id':'other'})).status,404);
assert.equal((await request('A/api'+query(),'POST','{}',{Origin:'https://other.test'})).status,403);
assert.equal((await request('A','GET',undefined,{'oai-authenticated-user-id':''})).status,302);
for(const file of ['one','two']){
 assert.equal((await request('A/file/'+file+query(),'PUT','bytes',{'Content-Length':'5'})).status,200);
 await post('attach',{file,name:file+'.pdf'});
}
await post('start');
for(const file of ['one','two'])await post('count',{file,count:1});
await post('page',{file:'one',page:1,...read});
await post('page',{file:'one',page:1,...read}); // replay
let d=await post('page',{file:'two',page:1,rows:[read.rows[0]],sample:'Duplicado',opening:null,closing:null});
assert.equal(d.project.rows.length,3);
const evidence=await (await request('A/evidence/one'+query()+'&page=1')).json();assert.match(evidence.text,/Diesel/);
await post('finish',{acceptProvisional:true},422);
await post('row',{row:d.project.rows[0].id,keep:true});
await post('row',{row:d.project.rows[2].id,excluded:true});
d=await post('bounds',{opening:100000,closing:115000});
assert.equal(d.projects[0].status,'pronto');
const sum=exSummary(d,d.project);assert.equal(sum.diff,0);assert.equal(sum.placed,20000);assert.equal(sum.groups.length,2);
await post('finish',{},422);await post('finish',{acceptProvisional:true});
await post('row',{row:d.project.rows[0].id,excluded:true},422);
const accounts=[{code:'1020',label:'Banco'},{code:'6201',label:'Carburante'},{code:'2260',label:'Inhaber'}];
await post('import',{accounts,mapping:{}},422);
d=await post('import',{accounts,mapping:{1020:'1020',4650:'6201',2260:'2260'}});
assert.equal(d.project.rows[0].soll,'6201');assert.equal(d.project.rows[2].excluded,true);assert.equal(d.project.closed,'concluído');assert.equal(exSummary(d,d.project).diff,0);
await post('archive');d=await post('archive');assert.equal(d.projects[0].status,'concluído');
await post('reopen');await post('row',{row:d.project.rows[0].id,soll:'6200',haben:'1020',confirm:true});
const second=await post('new',{...meta,name:'Extrato seguinte'});id=second.project.id;
let res=await request('A/file/one'+query(),'PUT','bytes',{'Content-Length':'5'});assert.equal(res.status,200);
await post('attach',{file:'one',name:'extrato.pdf'});await post('start');await post('count',{file:'one',count:1});
d=await post('page',{file:'one',page:1,...read});assert.equal(d.project.rows[0].soll,'6200');
company='B';id='';rev='';
d=await post('new',meta);assert.equal(d.projects.length,1);assert(d.accounts['4650']);assert(!d.accounts['6201']);
console.log('Contabilidade Express: leitura, referência, classificação, isolamento, concorrência, páginas repetidas, duplicados, Inhaber, saldos, mapeamento, memória e fecho verificados.');
