// Anúncio original para o RAV (12.12.2026): ao guardar a candidatura com o link, o anúncio é lido
// no portal (simulado) e guardado; o PDF mostra-o com o aspeto do portal.
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const JOBS='https://www.jobs.ch/de/stellenangebote/detail/5a3c8e21-7d4b-4c55-9a0e-2f1b6c9d8e70/',JOBUP='https://www.jobup.ch/de/jobs/detail/8c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f/',LI='https://www.linkedin.com/jobs/view/4100000001/';
(async()=>{
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1000},locale:'de-CH'});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 await p.goto(B+'/escritorio/rav');
 const app=(id,o)=>({id,docs:[],areas:['Bau'],date:'2026-12-09',consulted:'2026-12-09',...o});
 const client={id:'joaquim-1',firstName:'Joaquim Jorge',lastName:'Coutinho Ferreira',name:'Joaquim Jorge Coutinho Ferreira',active:true,rules:[],docs:[],profile:{town:'Winterthur'},
  apps:[app('a-jobs',{company:'Work Selection',job:'Dachdecker (m/w/d)',source:'jobs.ch',adUrl:JOBS,sentDate:'2026-12-10',channel:'E-mail',mailTo:'jobs@workselection.ch'}),
        app('a-jobup',{company:'Einwohnergemeinde Meikirch',job:'Reinigung',source:'jobup.ch',adUrl:JOBUP,sentDate:'2026-12-11',channel:'Portal'}),
        app('a-li',{company:'Muster Bau AG',job:'Bauarbeiter',source:'LinkedIn',adUrl:LI,sentDate:'2026-12-11',channel:'Portal'})]};
 const put=await p.evaluate(async c=>{const r=await fetch('/api/clients/'+c.id,{method:'PUT',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify(c)});return r.status},client);
 ok(put===200,'gravar cliente com 3 candidaturas: '+put);
 const rec=await R2('trennlux/clients/joaquim-1');const A=id=>rec.apps.find(a=>a.id===id);
 ok(A('a-jobs').adCapture?.source==='jobs.ch','jobs.ch: anúncio guardado ao gravar');
 ok(A('a-jobup').adCapture?.source==='jobup.ch'&&A('a-jobup').publicationDate==='2026-12-08','jobup.ch: anúncio guardado, data de publicação preenchida');
 ok(/429/.test(A('a-li').adCaptureError?.message||''),'LinkedIn fechado: fica o aviso «'+A('a-li').adCaptureError?.message+'»');
 const ad=await R2('trennlux/files/'+A('a-jobs').adCapture.id);
 ok(ad.company==='Work Selection'&&ad.salary==="CHF 34 – 40 / Stunde"&&ad.workload==='100%'&&ad.location==='Technikumstrasse 38, 8400 Winterthur'&&ad.logo?.type==='png','dados do anúncio: '+[ad.company,ad.salary,ad.workload,ad.location,ad.contract,ad.employment].join(' | '));
 ok(ad.description.filter(x=>x.t==='li').length===11&&ad.description.some(x=>x.t==='h'&&x.x==='Ihr Profil'),'descrição com títulos e pontos');
 const ad2=await R2('trennlux/files/'+A('a-jobup').adCapture.id);
 ok(ad2.workload==='40 – 60%'&&ad2.salary==="CHF 24'000 – 50'000 / Jahr"&&ad2.description.length>8,'jobup (descrição escapada, @graph): '+[ad2.workload,ad2.salary,ad2.contract,ad2.employment].join(' | '));
 for(const [id,name] of [['a-jobs','inserat-jobs'],['a-jobup','inserat-jobup']]){
  const bytes=await p.evaluate(async id=>{const r=await fetch('/api/clients/joaquim-1/apps/'+id+'/inserat.pdf');return r.ok?Array.from(new Uint8Array(await r.arrayBuffer())):r.status},id);
  ok(Array.isArray(bytes),'PDF do anúncio '+id);if(Array.isArray(bytes))fs.writeFileSync(S+name+'.pdf',Buffer.from(bytes));
 }
 const li=await p.evaluate(async()=>{const r=await fetch('/api/clients/joaquim-1/apps/a-li/inserat.pdf');return [r.status,(await r.json()).error]});
 ok(li[0]===422&&/Arquivar anúncio/.test(li[1]),'LinkedIn sem leitura: mensagem clara: '+li[1]);
 // Ficha: botão do anúncio
 await p.goto(B+'/escritorio/rav?cliente=joaquim-1&seccao=candidaturas');await p.waitForSelector('[data-pdf-one]');
 const btn=p.locator('a:has-text("Anúncio para o RAV (PDF)")');ok(await btn.count()===3,'botão «Anúncio para o RAV (PDF)» nas 3 candidaturas');
 await btn.first().scrollIntoViewIfNeeded();await p.screenshot({path:S+'ficha-candidaturas.png',fullPage:true});
 // PDF da ficha (período): candidatura + anúncio
 const out=await p.evaluate(async()=>{const r=await exportApplications(client,client.apps,'all');return {bytes:Array.from(r.bytes),notes:r.notes}});
 fs.writeFileSync(S+'pdf-ficha-periodo.pdf',Buffer.from(out.bytes));
 ok(out.notes.length===1&&/Muster Bau/.test(out.notes[0]),'PDF da ficha: só o LinkedIn fica a conferir: '+out.notes.join(' | '));
 ok(!errs.filter(e=>!/422/.test(e)).length,'sem erros na consola (fora o 422 esperado do LinkedIn): '+errs.join(' | '));
 await b.close();
})();
