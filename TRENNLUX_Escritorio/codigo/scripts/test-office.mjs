import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const map=new Map();let serial=0;
const bucket={async get(k){const o=map.get(k);return o&&{etag:o.etag,json:async()=>JSON.parse(o.value),text:async()=>o.value,body:o.value}},async put(k,value,{onlyIf}={}){const prev=map.get(k);if(onlyIf?.etagMatches&&prev?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&prev)return null;const obj={value,etag:String(++serial)};map.set(k,obj);return obj},async list({prefix}){return {objects:[...map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}};
const env={BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'},origin='https://example.test';
const request=(path,body,user='test')=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':user,Origin:origin,'X-RAV-Write':'1'},body:body&&JSON.stringify(body)}),env);
const read=async()=>(await request('/escritorio/api')).json();
async function act(action,fields={}){const {rev}=await read();const r=await request('/escritorio/api',{rev,action,...fields});assert.equal(r.status,200,await r.text());return (await read()).state}
assert.equal((await request('/escritorio/api',null,'')).status,401);
for(const [from,to] of [['/','/escritorio'],['/?cliente=demo','/escritorio/rav?cliente=demo'],['/?teste=gmx','/escritorio/rav?teste=gmx']]){
 const redirect=await request(from);
 assert.equal(redirect.status,302);
 assert.equal(redirect.headers.get('Location'),origin+to);
}
for(const path of ['/escritorio','/escritorio/rav','/escritorio/impostos','/escritorio/arquivo.zip'])assert.equal((await request(path)).status,200);
let s=await act('client',{name:'Cliente de ensaio'}),client=Object.keys(s.clients)[0];const old=(await read()).rev;
await act('start',{client});assert.equal((await request('/escritorio/api',{rev:old,action:'pause'})).status,409);
await act('pause');await act('resume');
const key='test/office/state.json',raw=JSON.parse(map.get(key).value);raw.timer.ms=1800000;raw.timer.since=Date.now();map.get(key).value=JSON.stringify(raw);
s=await act('stop');assert.equal(s.visits[0].cents,6000);assert.equal(s.timer,null);
await act('pay',{visit:s.visits[0].id,cents:2500,method:'TWINT'});
assert.equal((await request('/escritorio/api',{rev:(await read()).rev,action:'pay',visit:s.visits[0].id,cents:3600})).status,422);
await act('note',{client,kind:'Relatório',body:'Teste'});
const doc={id:'a'.repeat(64),name:'ensaio.pdf',relativePath:'DOCUMENTOS POR IDENTIFICAR/ensaio.pdf',confidence:'yellow',suggestedClientId:client,photoProposal:'data:image/jpeg;base64,/9j/2Q=='};
await act('archive',{schema:'trennlux.arquivo.v1',documents:[doc]});await act('assign',{client,document:doc.id});s=await act('photo',{client,document:doc.id});assert.equal((await request(s.clients[client].photo)).status,200);assert.equal((await request(s.clients[client].photo,null,'other')).status,404);
assert([...map.keys()].some(k=>k.startsWith('test/office/backups/')));
for(const [duration,expected] of [[300000,2500],[750000,2500],[900000,3000]]){
 await act('start',{client});
 const stored=JSON.parse(map.get(key).value);stored.timer.ms=duration;stored.timer.since=null;
 map.get(key).value=JSON.stringify(stored);
 const ended=await act('stop');assert.equal(ended.visits.at(-1).cents,expected);
}
const timed=s.visits[0];
const extras={visit:timed.id,envelopes:1,letters:1};
s=await act('visitMaterials',extras);
assert.equal(s.visits[0].cents,6850);
s=await act('finishReceipt',extras);
assert.equal(s.visits[0].cents,6850);
assert.equal(s.payments.at(-1).cents,4350);
s=await act('finishReceipt',extras);
assert.equal(s.payments.filter(p=>p.visit===timed.id).length,2);
await act('reset');await act('start',{client});await act('pause');s=await act('reset');
assert.equal(s.timer.ms,0);assert.equal(s.timer.since,null);
s=await act('fixed',{client,description:'Serviço de teste',cents:50000,advance:20000,method:'TWINT'});
const fixed=s.visits.at(-1),deposit=s.payments.at(-1);assert.equal(deposit.visit,fixed.id);assert(deposit.advance);assert.equal(fixed.cents-deposit.cents,30000);
await act('pay',{visit:fixed.id,cents:30000,method:'Transferência'});
console.log('Atendimento, concorrência, dívida, pagamento, relatório, arquivo, fotografia, isolamento e cópia verificados.');

const example="ÉLISA-MARIA D’ÁVILA DA SILVA";
const formatted="Élisa-Maria D’Ávila Da Silva";
const fresh=await act('client',{name:example});
assert.ok(Object.values(fresh.clients).some(c=>c.name===formatted));
const legacy=JSON.parse(map.get(key).value);
legacy.clients[client].name=example;
map.get(key).value=JSON.stringify(legacy);
const migrated=await read();
assert.equal(migrated.state.clients[client].name,formatted);
assert.equal(JSON.parse(map.get(key).value).clients[client].name,formatted);
assert.equal((await read()).rev,migrated.rev);
