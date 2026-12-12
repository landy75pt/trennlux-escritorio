// Caixa: cada computador tem o seu contador (12.12.2026). Dois postos ao mesmo tempo (Carlos e Andreia) não se misturam.
// node testes/salao/servidor.mjs &   depois   node testes/contador-posto/e2e.cjs   (SHOTS=pasta guarda capturas)
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',K='trennlux/office/state.json';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // Antes da mudança: um contador antigo a correr (s.timer) e um atendimento antigo já guardado.
 const now=Date.now();
 const st={clients:{},visits:[],payments:[],notes:[],documents:[],audit:[],rate:120,issuer:'TRENNLUX',address:'',...await R2(K).catch(()=>({}))};
 st.clients.cx={id:'cx',name:'Cliente Antigo',redeNo:'10'};st.clients.ca={id:'ca',name:'Ana Andreia Teste',redeNo:'11'};st.clients.cc={id:'cc',name:'Carlos Cliente Teste',redeNo:'12'};
 st.visits=[{id:'v0',number:1,client:'cx',date:new Date(now-86400000).toISOString(),start:now-86400000,ms:600000,rate:120,cents:2500,description:'Atendimento antigo'}];
 st.timer={id:'t-antigo',client:'cx',start:now-300000,since:now-300000,ms:0,rate:120,description:'Atendimento de escritório'};
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 const b=await chromium.launch();const errs=[];
 const posto=async nome=>{const c=await b.newContext({viewport:{width:1440,height:1000}});await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
  const p=await c.newPage();p.on('pageerror',e=>errs.push(nome+': '+e.message));await p.goto(B+'/escritorio');await p.waitForSelector('[data-id="Caixa"],#side nav a[href$="caixa"]');
  await p.evaluate(()=>{screen='Caixa';render()});await p.waitForSelector('#clock');return p};
 const carlos=await posto('Carlos'),andreia=await posto('Andreia');
 const estado=p=>p.$eval('#clock',e=>(e.querySelector('.timer-status')?.textContent||'')+' | '+(e.querySelector('.attendance-client')?.textContent||'')+' | '+(e.querySelector('.eyebrow')?.textContent||'')).catch(()=>'');
 const sync=async p=>{await p.evaluate(()=>refresh());await wait(150)};
 const btn=(p,a)=>p.click('#clock button[data-act="'+a+'"]');
 const pago=async p=>{await p.waitForSelector('#visitSummary[open]');await p.click('#summaryPaid');await p.waitForSelector('#visitSummary',{state:'hidden'});await wait(200);await p.evaluate(()=>{if(screen!=='Caixa'){screen='Caixa';render()}})};
 // 1) O contador antigo continua visível nos dois e pode ser parado (não se perde).
 ok(/A contar/.test(await estado(carlos))&&/Cliente Antigo/.test(await estado(andreia)),'contador antigo visível nos dois: '+await estado(andreia));
 await btn(carlos,'stop');await carlos.waitForFunction(()=>!state.timer);await pago(carlos);
 let r=await R2(K);ok(!r.timer&&r.visits.length===2&&r.visits[1].client==='cx'&&r.visits[1].ms>=290000,'contador antigo parado e guardado ('+Math.round(r.visits[1].ms/60000)+' min)');
 await sync(andreia);
 // 2) Carlos começa um atendimento: o da Andreia continua livre.
 await carlos.evaluate(()=>{cashPick='cc';clock()});await btn(carlos,'start');await carlos.waitForFunction(()=>state.timer);
 await sync(andreia);
 ok(/A contar/.test(await estado(carlos)),'Carlos: '+await estado(carlos));
 ok(!/A contar|Em pausa/.test(await estado(andreia))&&!!await andreia.$('#clock button[data-act="start"]:not([disabled])'),'Andreia continua livre: '+await estado(andreia));
 // 3) Andreia começa o dela sem atualizar (dados antigos no ecrã): não dá erro de «alterado noutro dispositivo».
 await andreia.evaluate(()=>{cashPick='ca';clock()});await btn(andreia,'start');await andreia.waitForFunction(()=>state.timer,null,{timeout:5000}).catch(()=>{});
 ok(/A contar/.test(await estado(andreia))&&/Ana Andreia/.test(await estado(andreia)),'Andreia começa o dela: '+await estado(andreia));
 await wait(1200);
 // 4) Carlos pausa: o da Andreia continua a contar.
 await btn(carlos,'pause');await carlos.waitForFunction(()=>state.timer?.since===null);await sync(andreia);await sync(carlos);
 ok(/Em pausa/.test(await estado(carlos))&&/Carlos Cliente/.test(await estado(carlos)),'Carlos em pausa: '+await estado(carlos));
 ok(/A contar/.test(await estado(andreia))&&/Ana Andreia/.test(await estado(andreia)),'Andreia continua a contar: '+await estado(andreia));
 if(process.env.SHOTS){for(const q of [carlos,andreia])await q.evaluate(()=>scrollTo(0,0));await carlos.screenshot({path:S+'1-carlos-em-pausa.png',fullPage:false});await andreia.screenshot({path:S+'2-andreia-a-contar.png',fullPage:false})}
 // 5) Andreia termina: Carlos continua em pausa.
 await btn(andreia,'stop');await andreia.waitForFunction(()=>!state.timer);await sync(carlos);
 ok(/Em pausa/.test(await estado(carlos)),'Carlos continua em pausa depois de a Andreia terminar: '+await estado(carlos));
 ok(/Ana Andreia/.test(await andreia.textContent('#summaryClient')),'Andreia vê o resumo do atendimento dela: '+await andreia.textContent('#summaryClient'));
 await pago(andreia);await sync(carlos);ok(/Em pausa/.test(await estado(carlos)),'«Pago» da Andreia não mexe no contador do Carlos: '+await estado(carlos));
 // 6) Carlos retoma e termina.
 await btn(carlos,'resume');await carlos.waitForFunction(()=>state.timer?.since!==null);await btn(carlos,'stop');await carlos.waitForFunction(()=>!state.timer);
 await sync(andreia);
 ok(/Carlos Cliente/.test(await carlos.textContent('#summaryClient')),'Carlos vê o resumo do atendimento dele: '+await carlos.textContent('#summaryClient'));
 ok(!/Carlos Cliente/.test(await estado(andreia)),'a Andreia não vê o atendimento do Carlos: '+await estado(andreia));
 if(process.env.SHOTS)await carlos.screenshot({path:S+'3-carlos-resumo.png'});
 await pago(carlos);await sync(andreia);
 r=await R2(K);
 ok(r.visits.length===4&&r.visits.map(v=>v.client).join(',')==='cx,cx,ca,cc','4 atendimentos guardados, nenhum perdido: '+r.visits.map(v=>v.client).join(','));
 ok(r.visits[2].station&&r.visits[3].station&&r.visits[2].station!==r.visits[3].station,'cada atendimento ficou com o seu computador');
 ok(!r.timer&&!Object.keys(r.timers||{}).length,'nenhum contador a correr no fim');
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
