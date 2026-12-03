import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';

// Exercise the source route directly: no build, live storage or real clock needed.
let now=Date.UTC(2026,10,25,9),serial=0,stateWrites=0;
const entries=new Map(),prefix='timer-test/',stateKey=prefix+'office/state.json';
const bucket={
 async get(key){const value=entries.get(key);return value?{etag:value.etag,text:async()=>value.body}:null},
 async put(key,body,{onlyIf}={}){
  const previous=entries.get(key);
  if(onlyIf?.etagMatches!==undefined&&previous?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&previous)return null;
  const value={etag:String(++serial),body};entries.set(key,value);if(key===stateKey)stateWrites++;return value;
 }
};
class ClockDate extends Date{static now(){return now}}
const sandbox={Date:ClockDate,crypto:webcrypto,Response,Request,Headers,
 json:(body,status=200)=>Response.json(body,{status}),
 idOK:id=>/^[a-zA-Z0-9-]{1,80}$/.test(id),
 records:async()=>[{id:'rav-client',name:'Cliente RAV',active:true,profile:{street:'Rua de ensaio'}}]
};
vm.runInNewContext(await readFile(new URL('../src/office-server.js',import.meta.url),'utf8')+'\nglobalThis.route=officeRoute;',sandbox);
async function request(body){
 const response=await sandbox.route(new Request('https://example.test/escritorio/api',body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{}),bucket,prefix,'/escritorio/api');
 return {status:response.status,body:await response.json()};
}
const read=async()=>(await request()).body;
async function act(action,fields={},status=200){
 const current=await read(),response=await request({rev:current.rev,action,...fields});
 assert.equal(response.status,status,JSON.stringify(response.body));
 if(status===200){assert.equal(response.body.ok,true);assert(response.body.state);assert(Array.isArray(response.body.rav));assert.equal(response.body.rev,(await read()).rev)}
 return response.body;
}
const identity=timer=>({...(timer.id?{timerId:timer.id}:{}),timerStart:timer.start,client:timer.client});

await act('start',{},422);
await act('start',{client:'unknown-client'},422);
assert.equal((await read()).state.timer,null);
const created=await act('client',{name:'Cliente de ensaio'}),client=Object.keys(created.state.clients)[0];
let started=await act('start',{client,description:'Consulta fiscal',requestId:'start-1'}),timer=started.state.timer;
assert.match(timer.id,/^[a-f0-9-]{36}$/);
assert.equal(timer.requestId,'start-1');assert.equal(timer.description,'Consulta fiscal');assert.equal(timer.rate,120);
await act('start',{client},422);
now+=3*60000;
let paused=await act('pause',identity(timer));
assert.equal(paused.state.timer.ms,180000);assert.equal(paused.state.timer.since,null);assert.equal(paused.state.timer.id,timer.id);
await act('pause',identity(timer),422);
now+=2*60000;
const resumed=await act('resume',identity(timer));
assert.equal(resumed.state.timer.ms,180000);assert.equal(resumed.state.timer.since,now);
now+=2*60000;
const stopBody={rev:(await read()).rev,action:'stop',requestId:'stop-1',...identity(timer)};
const stopped=await request(stopBody);
assert.equal(stopped.status,200);assert.equal(stopped.body.state.timer,null);
const visit=stopped.body.state.visits.at(-1);
assert.equal(visit.ms,300000);assert.equal(visit.cents,2500);assert.equal(visit.description,'Consulta fiscal');
assert.equal(visit.timerId,timer.id);assert.equal(visit.requestId,'stop-1');
now+=60*60000;
assert.equal((await read()).state.visits.at(-1).ms,300000);
const writesBeforeReplay=stateWrites;
const replay=await request(stopBody);
assert.equal(replay.status,200);assert.equal(replay.body.rev,stopped.body.rev);assert.equal(replay.body.state.visits.length,1);
assert.equal(stateWrites,writesBeforeReplay,'A retry must not rewrite state or append an audit entry');

started=await act('start',{client,requestId:'start-2'});
const second=started.state.timer;
assert.notEqual(second.id,timer.id);assert.equal(second.description,'Atendimento de escritório');
const lateReplay=await request(stopBody);
assert.equal(lateReplay.status,200);assert.equal(lateReplay.body.state.timer.id,second.id);assert.equal(lateReplay.body.rev,started.rev);
for(const action of ['pause','resume','stop','reset'])await act(action,{...identity(timer),requestId:'stale-'+action},422);
await act('pause',{...identity(second),client:'rav-client'},422);
await act('stop',{...identity(second),timerStart:second.start-1,requestId:'bad-start'},422);
await act('stop',{...identity(second),requestId:'stop-1'},422);
assert.equal((await read()).state.timer.id,second.id);
assert.equal((await request({rev:stopped.body.rev,action:'pause',...identity(second)})).status,409);

// Both identical concurrent requests succeed, but the compare-and-swap stores one visit.
now+=900000;
const concurrentBody={rev:(await read()).rev,action:'stop',...identity(second),requestId:'stop-concurrent',description:'Descrição final'};
const concurrent=await Promise.all([request(concurrentBody),request(concurrentBody)]);
assert.deepEqual(concurrent.map(result=>result.status),[200,200]);
let snapshot=await read();
assert.equal(snapshot.state.visits.length,2);assert.equal(snapshot.state.visits.at(-1).cents,3000);
assert.equal(snapshot.state.visits.at(-1).description,'Descrição final');assert.equal(snapshot.state.timer,null);
assert.equal(concurrent[0].body.rev,concurrent[1].body.rev);

// A stored pre-change timer has no id. Its start/client guard and legacy calls still work.
const legacyStart=now;
snapshot.state.timer={client,start:legacyStart,since:now,ms:0,rate:120};
await bucket.put(stateKey,JSON.stringify(snapshot.state));
now+=60000;
paused=await act('pause');assert.equal(paused.state.timer.ms,60000);
now+=60000;
await act('resume',{timerStart:legacyStart,client});
now+=60000;
const legacyStop={rev:(await read()).rev,action:'stop',timerStart:legacyStart,client,requestId:'legacy-stop'};
const legacy=await request(legacyStop);assert.equal(legacy.status,200);assert.equal(legacy.body.state.visits.at(-1).ms,120000);
assert.equal((await request(legacyStop)).status,200);

// Reset retains the session identity and pause state; tariff and CHF 25 minimum stay unchanged.
await act('reset');
for(const [duration,expected] of [[300000,2500],[750000,2500],[900000,3000]]){
 const begun=await act('start',{client:'rav-client'});now+=duration;
 const finished=await act('stop',{...identity(begun.state.timer),requestId:'charge-'+duration});
 assert.equal(finished.state.visits.at(-1).cents,expected);
}
const resetStart=await act('start',{client});now+=30000;
await act('pause',identity(resetStart.state.timer));
const reset=await act('reset',identity(resetStart.state.timer));
assert.equal(reset.state.timer.id,resetStart.state.timer.id);assert.equal(reset.state.timer.ms,0);assert.equal(reset.state.timer.since,null);
await act('start',{client,requestId:{}},422);
console.log('Office timer source: fake-clock pause/resume/stop, canonical snapshots, duplicate and concurrent Stop, stale session guards, legacy timers, client validation and unchanged tariff verified.');

const beforeLateStart=await read();
const repeatedStart=await act('start',{client,requestId:'start-1'});
assert.equal(repeatedStart.rev,beforeLateStart.rev);
assert.deepEqual(repeatedStart.state.timer,beforeLateStart.state.timer);
assert.equal(repeatedStart.state.visits.find(v=>v.startRequestId==='start-1').client,client);
await act('start',{client:'rav-client',requestId:'start-1'},422);

{
const ended=await act('stop',identity(reset.state.timer));
const visit=ended.state.visits.at(-1);
const closed=await act('finishReceipt',{visit:visit.id});
const receipt=closed.state.payments.find(p=>p.id===closed.state.visits.at(-1).receiptId);
assert.equal(receipt.client,client);
assert.equal(receipt.cents,visit.cents);
assert.equal(closed.state.counterCleared,true);
const again=await act('finishReceipt',{visit:visit.id});
assert.deepEqual(again.state.payments,closed.state.payments);
}
