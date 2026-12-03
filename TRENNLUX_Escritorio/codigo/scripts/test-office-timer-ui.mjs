import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import test from 'node:test';

const source=fs.readFileSync('src/office.html','utf8').split('<script>').at(-1).split('</script>')[0]
 .replace('/*OFFICE_TIMER*/',()=>fs.readFileSync('src/office-timer.js','utf8'))
 .replace('},20000);payLaunch();','},20000);');
const initial=()=>({clients:{one:{id:'one',name:'Cliente um'}},visits:[],payments:[],notes:[],documents:[],timer:{id:'session-one',client:'one',start:100000,since:100000,ms:0,rate:120},rate:120});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
function setup(fetch){
 const elements=new Map();let now=160000;
 const get=id=>{
  if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,open:false,disabled:false,dataset:{},classList:{remove(){},toggle(){},contains(){return false}},querySelector(){return get(id+'-submit')},setAttribute(){},focus(){this.focused=true},showModal(){this.open=true},close(){this.open=false},addEventListener(){}});
  return elements.get(id);
 };
 class ClockDate extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 const context=vm.createContext({document:{getElementById:get,addEventListener(){},body:{classList:{add(){},remove(){},toggle(){},contains(){return false}}}},window:{addEventListener(){}},Date:ClockDate,fetch,crypto:webcrypto,AbortController,Response,URLSearchParams,location:{search:''},setInterval(){},setTimeout(){return 0},clearTimeout(){},console});
 vm.runInContext(source,context);
 const run=code=>vm.runInContext(code,context);
 run('render=()=>clock();state='+JSON.stringify(initial())+";rav=[];rev='before';clock()");
 return {run,get,setNow:value=>{now=value}};
}
function stopped(body){const state=initial();state.timer=null;state.visits=[{id:'visit-one',client:'one',start:100000,date:new Date(160000).toISOString(),ms:60000,cents:2500,description:'Atendimento',requestId:body.requestId}];return {ok:true,state,rav:[],rev:'after'}}

test('STOP immediately freezes the view, sends one save and opens the summary after saving',async()=>{
 const post=deferred();let requests=0,body;
 const ui=setup(async(url,options)=>{requests++;body=JSON.parse(options.body);return post.promise});
 const saving=ui.run("action('stop','')");
 assert.equal(requests,1);assert.equal(body.action,'stop');assert.equal(body.client,'one');assert.equal(body.timerId,'session-one');
 assert.equal(ui.get('dlg').open,false);assert.match(ui.get('clock').innerHTML,/A terminar…/);
 ui.setNow(170000);ui.run('clock()');assert.match(ui.get('clock').innerHTML,/>00:01:00<\/span>/);
 await ui.run("action('stop','')");assert.equal(requests,1);
 post.resolve(Response.json(stopped(body)));await saving;
 ui.setNow(190000);ui.run('clock()');assert.equal(ui.run('state.timer'),null);
 assert.match(ui.get('clock').innerHTML,/Terminado/);assert.match(ui.get('clock').innerHTML,/>00:01:00<\/span>/);
 assert.equal(ui.run('state.visits.length'),1);
 assert.equal(ui.get('visitSummary').open,true);
 assert.match(ui.get('summaryAmount').textContent,/25.00/);
 assert.doesNotMatch(ui.get('summaryDetails').innerHTML,/Pausas/);
 ui.run('showVisitSummary({...state.visits[0],ms:20000})');
 assert.match(ui.get('summaryDetails').innerHTML,/Pausas descontadas<\/dt><dd>00:00:40/);
});

test('a poll started before STOP cannot restore a running timer afterwards',async()=>{
 const oldRead=deferred(),post=deferred();let body;
 const ui=setup((url,options)=>{if(options.method==='POST'){body=JSON.parse(options.body);return post.promise}return oldRead.promise});
 const polling=ui.run('refresh()'),saving=ui.run("action('stop','')");
 post.resolve(Response.json(stopped(body)));await saving;
 oldRead.resolve(Response.json({state:initial(),rav:[],rev:'before'}));await polling;
 assert.equal(ui.run('state.timer'),null);assert.equal(ui.run('rev'),'after');
});

test('a saved STOP with a lost response is reconciled without creating a second visit',async()=>{
 let body,posts=0;
 const ui=setup(async(url,options)=>{if(options.method==='POST'){posts++;body=JSON.parse(options.body);throw Error('Connection lost after save')}return Response.json(stopped(body))});
 await ui.run("action('stop','')");
 assert.equal(posts,1);assert.equal(ui.run('state.timer'),null);assert.equal(ui.run('timerFailure'),null);
 assert.match(ui.get('clock').innerHTML,/Atendimento terminado e guardado/);
});

test('retry after an unconfirmed STOP reuses request and session identities',async()=>{
 const bodies=[];let failing=true;
 const ui=setup(async(url,options)=>{
  if(options.method==='POST'){const body=JSON.parse(options.body);bodies.push(body);if(failing)throw Error('Offline');return Response.json(stopped(body))}
  return Response.json({state:initial(),rav:[],rev:'before'});
 });
 await assert.rejects(ui.run("action('stop','')"),/Não foi possível confirmar/);
 assert.match(ui.get('clock').innerHTML,/Por confirmar/);assert.match(ui.get('clock').innerHTML,/Tentar novamente/);
 failing=false;await ui.run("action('retry-timer','')");
 assert.equal(bodies.length,2);assert.equal(bodies[0].requestId,bodies[1].requestId);assert.equal(bodies[0].timerId,bodies[1].timerId);
 assert.equal(ui.run('state.timer'),null);assert.equal(ui.run('timerFailure'),null);
});

test('starting requires an explicit client and preserves that client in the request',async()=>{
 let body,requests=0;
 const ui=setup(async(url,options)=>{requests++;body=JSON.parse(options.body);return Response.json({state:{...initial(),timer:{...initial().timer,description:body.description}},rav:[],rev:'started'})});
 ui.run('state.timer=null');await assert.rejects(ui.run("runTimerAction('start',{client:''})"),/Seleciona o cliente/);assert.equal(requests,0);
 await ui.run("runTimerAction('start',{client:'one',description:'Correspondência'})");
 assert.equal(body.client,'one');assert.equal(body.description,'Correspondência');assert.ok(body.requestId);
});

for(const button of ['summaryPaid','summaryPrint']){
 test(button+' saves the receipt and restores the empty home search',async()=>{
  let visit;
  const ui=setup(async(url,options)=>{
   const b=JSON.parse(options.body);
   if(b.action==='stop'){const snap=stopped(b);visit=snap.state.visits[0];return Response.json(snap)}
   assert.equal(b.action,'finishReceipt');assert.equal(b.visit,visit.id);
   return Response.json({state:{...initial(),timer:null,counterCleared:true,visits:[{...visit,receiptId:'receipt'}],payments:[{id:'receipt',visit:visit.id,number:1,date:visit.date,cents:visit.cents}]},rev:'closed',rav:[]});
  });
  ui.run("window.print=()=>{window.printed=true};current='one';search='Cliente';showResults=true");
  await ui.run("action('stop','')");
  if(button==='summaryPrint'){
   await ui.get('summaryPrint').onclick();
   assert.equal(ui.get('visitSummary').open,true);
   assert.equal(ui.run('state.payments.length'),0);
  }
  await ui.get('summaryPaid').onclick();
  assert.equal(ui.get('summaryError').textContent,'');
  assert.equal(ui.get('visitSummary').open,false);
  assert.equal(ui.run("screen==='Início'&&!current&&!search&&!showResults"),true);
  assert.match(ui.get('clock').innerHTML,/00:00:00/);
  assert.doesNotMatch(ui.get('clock').innerHTML,/Cliente um/);
  assert.equal(ui.get('search').focused,true);
  assert.equal(ui.run('Boolean(window.printed)'),button==='summaryPrint');
 });
}

test('selecting a result keeps the timer at zero until an explicit start',async()=>{
 for(const fromProfile of [false,true]){
  const requests=[];
  const ui=setup(async(url,options)=>{
   const body=JSON.parse(options.body);requests.push(body);
   return Response.json({state:initial(),rav:[],rev:'started'});
  });
  ui.run("state.timer=null;state.clients.one.dob='1980-12-24';search='24.12.1980'");
  if(fromProfile){
   await ui.run("action('open','one')");
   await ui.run("action('start','')");
  }else{
   assert.match(ui.run('directory()'),/data-act="open" data-id="one"/);
   await ui.run("action('start','')");
   assert.equal(ui.get('search').focused,true);
   assert.equal(requests.length,0);
   await ui.run("action('open','one')");
   ui.setNow(190000);ui.run('clock()');
   assert.equal(requests.length,0);
   assert.match(ui.get('clock').innerHTML,/Cliente um/);
   assert.match(ui.get('clock').innerHTML,/00:00:00/);
   await ui.run("action('start','')");
  }
  assert.equal(requests.length,1);assert.equal(requests[0].client,'one');
  assert.equal(ui.get('dlg').open,false);
 }
});
