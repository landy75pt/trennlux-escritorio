// RAV Assist → Pagamentos: escolher os meses um a um, cada um com o seu valor, num só recibo; botão Imprimir (12.12.2026).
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
 // Três meses no mesmo recibo, cada um com o seu valor: setembro 90, outubro 90, novembro 120, por transferência.
 await p.fill(F('month'),'2026-09');await p.dispatchEvent(F('month'),'change');
 await p.selectOption(F('paymentState'),'paid');await p.fill(F('amount'),'90');
 await p.click('[data-pay-add]');await p.click('[data-pay-add]');
 const rows=p.locator('.pay-row');ok(await rows.count()===2,'duas linhas de meses extra');
 ok(await rows.nth(0).locator('[name=extraMonth]').inputValue()==='2026-10'&&await rows.nth(1).locator('[name=extraMonth]').inputValue()==='2026-11','meses seguintes propostos');
 await rows.nth(1).locator('[name=extraAmount]').fill('120');
 await p.fill(F('paidOn'),'2026-12-12');await p.selectOption(F('method'),'Transferência');
 const hint=await p.textContent('[data-pay-split]');ok(/3 meses/.test(hint)&&/300,00/.test(hint),'aviso: '+hint);
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'1-escolher-meses.png'});
 await p.click('#payment button.primary');await p.waitForSelector('.receipt-ready');
 ok(/RAV-2026-0001/.test(await p.textContent('.receipt-ready')),'aviso com o recibo e botão Imprimir');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'2-recibo-pronto.png'});
 // Botão Imprimir: o PDF vai para a moldura de impressão.
 await p.click('.receipt-ready [data-print-receipt]');await p.waitForSelector('#receiptPrint',{state:'attached'});
 ok(/^blob:/.test(await p.getAttribute('#receiptPrint','src')),'Imprimir recibo abre a impressão');
 let dl=p.waitForEvent('download');await p.click('.receipt-ready [data-receipt]');const d1=await dl;
 ok(d1.suggestedFilename()==='Recibo-RAV-2026-0001.pdf','PDF: '+d1.suggestedFilename());await d1.saveAs(S+'Recibo-RAV-2026-0001.pdf');
 let r=await R2();const sp=r.servicePayments;
 ok(sp['2026-09'].cents===9000&&sp['2026-10'].cents===9000&&sp['2026-11'].cents===12000&&['2026-09','2026-10','2026-11'].every(m=>sp[m].state==='paid'&&sp[m].receipt==='RAV-2026-0001'&&sp[m].method==='Transferência'),'3 meses pagos, cada um com o seu valor');
 ok(r.receipts?.length===1&&r.receipts[0].cents===30000&&r.receipts[0].months.length===3,'um só recibo com os 3 meses');
 ok(r.servicePayments['2026-08'].cents===9000&&!r.servicePayments['2026-08'].receipt,'agosto sem mudanças');
 // Mês já pago não entra noutro recibo.
 await p.fill(F('month'),'2026-12');await p.dispatchEvent(F('month'),'change');await p.selectOption(F('paymentState'),'paid');await p.fill(F('amount'),'90');
 await p.click('[data-pay-add]');await p.locator('.pay-row [name=extraMonth]').fill('2026-11');await p.fill(F('paidOn'),'2026-12-12');
 await p.click('#payment button.primary');await p.waitForTimeout(400);
 ok(/Já está pago/.test(await p.textContent('#status')),'avisa mês já pago: '+await p.textContent('#status'));
 // Recibo de um mês já pago antes (agosto).
 await p.goto(B+'/escritorio/rav?cliente='+ID+'&seccao=pagamentos');await p.waitForSelector('#payment');
 await p.click('[data-receipt-month="2026-08"]');await p.waitForSelector('[data-print-receipt="RAV-2026-0002"]');
 ok(true,'agosto: recibo RAV-2026-0002');
 r=await R2();ok(r.receipts.length===2,'sem recibos repetidos: '+r.receipts.length);
 // «Imprimir recibo» ao lado de «Guardar»: guarda com recibo e imprime logo.
 await p.evaluate(()=>document.getElementById('receiptPrint')?.remove());
 await p.fill(F('month'),'2026-12');await p.dispatchEvent(F('month'),'change');await p.selectOption(F('paymentState'),'paid');await p.fill(F('amount'),'90');await p.fill(F('paidOn'),'2026-12-12');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'3-botao-imprimir.png'});
 await p.click('[data-pay-print]');await p.waitForSelector('#receiptPrint',{state:'attached'});
 r=await R2();ok(r.servicePayments['2026-12'].receipt==='RAV-2026-0003','Imprimir recibo guarda e imprime: '+r.servicePayments['2026-12'].receipt);
 // Os mesmos meses de um recibo já feito: imprime esse recibo, sem criar outro.
 await p.evaluate(()=>document.getElementById('receiptPrint')?.remove());
 await p.fill(F('month'),'2026-09');await p.dispatchEvent(F('month'),'change');await p.click('[data-pay-add]');await p.click('[data-pay-add]');
 await p.click('[data-pay-print]');await p.waitForSelector('#receiptPrint',{state:'attached'});
 r=await R2();ok(r.receipts.length===3,'reimprime o recibo existente sem criar outro: '+r.receipts.length);
 await p.goto(B+'/escritorio/rav?cliente='+ID+'&seccao=pagamentos');await p.waitForSelector('#payment');
 // Um mês só, como antes (sem recibo): continua igual.
 await p.fill(F('month'),'2026-12');await p.dispatchEvent(F('month'),'change');await p.selectOption(F('paymentState'),'open');await p.click('#payment button.primary');await p.waitForTimeout(600);
 r=await R2();ok(r.servicePayments['2026-12']?.state==='open','um mês em aberto guarda como antes');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'2-historico-com-recibos.png'});
 // «Ficha do Escritório» abre só a ficha da cliente, sem a lista.
 const K='trennlux/office/state.json',st={visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:'',...JSON.parse(await (await fetch(I+encodeURIComponent(K))).text())};
 st.clients[ID]={id:ID,name:'Ferreira Costa Ana',redeNo:'7',street:'Usterstrasse 10',postcode:'8620',town:'Wetzikon'};
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 await p.goto(B+'/escritorio/rav?cliente='+ID+'&seccao=pagamentos');await p.waitForSelector('#payment');
 ok(/vista=ficha/.test(await p.getAttribute('#officeClient','href')),'link da ficha com vista=ficha');
 await p.click('#officeClient');await p.waitForSelector('#clientProfile.solo');
 ok(!(await p.$('.client-list')),'ficha sem a lista de clientes');ok(!(await p.textContent('#message')||'').trim(),'sem mensagem de erro: '+await p.textContent('#message'));
 ok(await p.$$eval('#clientProfile.solo details',d=>d.every(x=>x.open)),'dados todos abertos');
 ok(/RAV-2026-0001/.test(await p.textContent('.rav-pay-history')),'histórico de pagamentos RAV na ficha');
 await p.screenshot({path:S+'4-ficha-do-escritorio.png',fullPage:true});
 await p.click('.solo-head [data-act="tab"]');await p.waitForSelector('.client-list');ok(true,'«Lista de clientes» volta à lista');
 // Abrir uma cliente a partir da lista também mostra só a ficha.
 await p.fill('#clientFilters [name=name]','Ferreira Costa');await p.waitForSelector('[data-act="open"][data-id="'+ID+'"]');await p.click('[data-act="open"][data-id="'+ID+'"]');
 await p.waitForSelector('#clientProfile.solo');ok(!(await p.$('.client-list'))&&!(await p.$('.solo-head a')),'da lista: só a ficha, sem «Voltar ao RAV»');
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
