// RAV Assist → Pagamentos: vários meses de uma vez e recibo em PDF (12.12.2026).
// node testes/salao/servidor.mjs &   depois   node testes/pagamentos-rav/e2e.cjs   (SHOTS=pasta guarda capturas e recibos)
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',ID='rav-ana-1';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const R2=async()=>JSON.parse(await (await fetch(I+encodeURIComponent('trennlux/clients/'+ID))).text());
(async()=>{
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1400},colorScheme:'dark',acceptDownloads:true});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 const put=await p.request.put(B+'/api/clients/'+ID,{headers:{'X-RAV-Write':'1',Origin:B,'Content-Type':'application/json'},data:{id:ID,firstName:'Ana',lastName:'Ferreira Costa',name:'Ana Ferreira Costa',active:true,rules:[],docs:[],apps:[],contract:{kind:'notice',received:'2026-08-15'},profile:{street:'Usterstrasse 10',postcode:'8620',town:'Wetzikon',phone:'076 111 22 33'},servicePayments:{'2026-08':{state:'paid',cents:9000,paidOn:'2026-08-30'}}}});
 ok(put.ok(),'ficha de teste criada');
 await p.goto(B+'/escritorio/rav?cliente='+ID+'&seccao=pagamentos');await p.waitForSelector('#payment');
 const F=n=>'#payment [name="'+n+'"]';
 // Três meses de uma vez: setembro a novembro, CHF 270 por transferência.
 await p.fill(F('month'),'2026-09');await p.dispatchEvent(F('month'),'change');
 await p.fill(F('monthTo'),'2026-11');await p.dispatchEvent(F('monthTo'),'change');
 await p.fill(F('amount'),'270');await p.fill(F('paidOn'),'2026-12-12');await p.selectOption(F('method'),'Transferência');
 const hint=await p.textContent('[data-pay-split]');ok(/3 meses/.test(hint)&&/90,00 por mês/.test(hint),'aviso: '+hint);
 ok(await p.inputValue(F('paymentState'))==='paid','estado passa a Pago');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'1-varios-meses.png'});
 let dl=p.waitForEvent('download');await p.click('#payment button.primary');const d1=await dl;
 ok(d1.suggestedFilename()==='Recibo-RAV-2026-0001.pdf','recibo descarregado: '+d1.suggestedFilename());await d1.saveAs(S+'Recibo-RAV-2026-0001.pdf');
 let r=await R2();
 ok(['2026-09','2026-10','2026-11'].every(m=>r.servicePayments[m].state==='paid'&&r.servicePayments[m].cents===9000&&r.servicePayments[m].receipt==='RAV-2026-0001'&&r.servicePayments[m].method==='Transferência'),'3 meses pagos com o recibo');
 ok(r.receipts?.length===1&&r.receipts[0].cents===27000&&r.receipts[0].months.length===3,'recibo guardado na ficha');
 ok(r.servicePayments['2026-08'].cents===9000&&!r.servicePayments['2026-08'].receipt,'agosto sem mudanças');
 // Mês já pago não entra noutro intervalo.
 await p.fill(F('month'),'2026-11');await p.dispatchEvent(F('month'),'change');await p.fill(F('monthTo'),'2026-12');await p.dispatchEvent(F('monthTo'),'change');
 await p.fill(F('amount'),'180');await p.fill(F('paidOn'),'2026-12-12');await p.click('#payment button.primary');await p.waitForTimeout(400);
 ok(/Já está pago/.test(await p.textContent('#status')),'avisa mês já pago: '+await p.textContent('#status'));
 // Recibo de um mês já pago antes (agosto) e repetir o recibo dos 3 meses.
 await p.goto(B+'/escritorio/rav?cliente='+ID+'&seccao=pagamentos');await p.waitForSelector('#payment');
 dl=p.waitForEvent('download');await p.click('[data-receipt-month="2026-08"]');const d2=await dl;await d2.saveAs(S+d2.suggestedFilename());ok(d2.suggestedFilename()==='Recibo-RAV-2026-0002.pdf','agosto: '+d2.suggestedFilename());
 await p.waitForSelector('[data-receipt="RAV-2026-0002"]');
 dl=p.waitForEvent('download');await p.click('[data-receipt="RAV-2026-0001"] >> nth=0');const d3=await dl;ok(d3.suggestedFilename()==='Recibo-RAV-2026-0001.pdf','repetir recibo com o mesmo número');
 r=await R2();ok(r.receipts.length===2,'sem recibos repetidos: '+r.receipts.length);
 // Um mês só, como antes (sem recibo): continua igual.
 await p.fill(F('month'),'2026-12');await p.dispatchEvent(F('month'),'change');await p.selectOption(F('paymentState'),'open');await p.click('#payment button.primary');await p.waitForTimeout(600);
 r=await R2();ok(r.servicePayments['2026-12']?.state==='open','um mês em aberto guarda como antes');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'2-historico-com-recibos.png'});
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
