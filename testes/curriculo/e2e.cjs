const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
(async()=>{
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true,locale:'de-CH'});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 await p.goto(B+'/escritorio/rav');await p.waitForSelector('#newCv');
 ok(await p.locator('#newCv').isVisible(),'botão «Novo currículo» na lista do RAV Assist');
 await p.screenshot({path:S+'01-rav.png'});
 await p.click('#newCv');await p.waitForURL('**/escritorio/rav/curriculo');
 await p.waitForSelector('.cv-tpl canvas');
 await p.fill('#cvFind','maria');await p.click('[data-pick="maria-1"]');
 await p.waitForFunction(()=>document.querySelector('[name="person.firstName"]').value==='Maria');
 ok(await p.inputValue('[name="person.street"]')==='Badenerstrasse 120','morada preenchida da ficha');
 ok(await p.inputValue('[name="person.dob"]')==='1986-04-12','data de nascimento preenchida');
 await p.fill('[name="person.nationality"]','Portugiesisch');
 await p.selectOption('[name="person.permit"]',{index:2});
 await p.selectOption('[name="person.civil"]','verheiratet');
 await p.selectOption('[name="person.license"]','yes');
 await p.fill('[name="person.children"]','2');await p.fill('[name="person.childrenAges"]','6 und 11 Jahre');
 await p.fill('[name="person.swissSince"]','2014');
 await p.setInputFiles('#cvPhotoFile',__dirname+'/foto-teste.jpg');
 await p.waitForSelector('#cvPhotoBox img');
 // experiência (fora de ordem de propósito)
 const exp=[['04.2014','08.2017',false,'Hotel Seerose AG','Zürich','Zimmermädchen','Reinigung der Gästezimmer\nWäscheservice'],['09.2017','',true,'Muster Reinigung GmbH','Zürich','Reinigungsmitarbeiterin','Unterhaltsreinigung von Büros und Praxen\nBedienung von Reinigungsmaschinen\nEndreinigung nach Umzügen'],['2006','2013',false,'Lar São José','Braga, Portugal','Pflegehelferin','Betreuung älterer Menschen']];
 for(const e of exp){await p.click('#cvAddExperience');const r=p.locator('#cvExperience .cv-row').last();await r.locator('[data-f=from]').fill(e[0]);if(e[2])await r.locator('[data-f=current]').check();else await r.locator('[data-f=to]').fill(e[1]);await r.locator('[data-f=company]').fill(e[3]);await r.locator('[data-f=place]').fill(e[4]);await r.locator('[data-f=role]').fill(e[5]);await r.locator('[data-f=tasks]').fill(e[6])}
 const edu=[['1992','1998','primar','Escola Primária de Gualtar','Braga, Portugal',''],['2015','2015','kurs','Reinigungskurs Grundlagen (Hotelleriesuisse)','Zürich','Zertifikat'],['1998','2004','sek','Escola Secundária Carlos Amarante','Braga, Portugal','12.º ano']];
 for(const e of edu){await p.click('#cvAddEducation');const r=p.locator('#cvEducation .cv-row').last();await r.locator('[data-f=from]').fill(e[0]);await r.locator('[data-f=to]').fill(e[1]);await r.locator('[data-f=type]').selectOption(e[2]);await r.locator('[data-f=school]').fill(e[3]);await r.locator('[data-f=place]').fill(e[4]);await r.locator('[data-f=diploma]').fill(e[5])}
 await p.click('#cvAddLanguage');const lr=p.locator('#cvLanguages .cv-row').last();await lr.locator('[data-f=lang]').fill('Portugiesisch');await lr.locator('[data-f=level]').selectOption('Muttersprache');
 await p.locator('#cvLanguages .cv-row').first().locator('[data-f=level]').selectOption('Mittlere Kenntnisse (B1)');
 const profile=await p.inputValue('#cvProfile');ok(/Mitarbeiterin mit \d+ Jahren Berufserfahrung, zuletzt in der Reinigung/.test(profile),'texto de personalidade em alemão: '+profile.slice(0,120));
 const letter=await p.inputValue('#cvLetterText');ok(/Zurzeit arbeite ich bei Muster Reinigung GmbH als Reinigungsmitarbeiterin/.test(letter),'carta usa a experiência atual');
 // PDFs por modelo
 for(const t of ['rose','salbei','lavendel','marine','anthrazit','petrol']){
  await p.click('.cv-tpl[data-t="'+t+'"]');
  const bytes=await p.evaluate(async()=>{const u=await buildCv();return Array.from(u)});fs.writeFileSync(S+'cv-'+t+'.pdf',Buffer.from(bytes));
  const lb=await p.evaluate(async()=>{const u=await buildLetter();return Array.from(u)});fs.writeFileSync(S+'letter-'+t+'.pdf',Buffer.from(lb));
 }
 await p.click('.cv-tpl[data-t="rose"]');
 // Ver o currículo guarda-o sozinho na ficha (sem perguntar).
 await p.click('[data-out=cv][data-do=preview]');await p.waitForSelector('#cvPreview:not([hidden])');await p.waitForSelector('#cvStatus:has-text("guardado na ficha")',{timeout:15000});
 const rec=await R2('trennlux/clients/maria-1');ok(rec.docs.length===1&&rec.docs[0].kind==='Lebenslauf'&&rec.docs[0].file.id,'PDF nos documentos do RAV Assist: '+rec.docs.map(d=>d.name));
 const draft=await R2('trennlux/cv/maria-1.json');ok(draft&&draft.experience.length===3&&draft.person.photo.startsWith('data:image/jpeg'),'rascunho guardado com foto e 3 empresas');
 await p.click('[data-out=letter][data-do=preview]');await p.waitForSelector('#cvStatus:has-text("Bewerbungsschreiben guardado")',{timeout:15000});
 await p.click('[data-out=cv][data-do=email]');await p.click('[data-send=cv]');await p.waitForSelector('#cvStatus.bad');
 ok(/Resend/.test(await p.textContent('#cvStatus')),'e-mail sem Resend dá aviso claro: '+await p.textContent('#cvStatus'));
 await p.click('[data-cancel]');
 await p.evaluate(()=>{document.getElementById('cvStatus').textContent=''});
 await p.screenshot({path:S+'02-curriculo-full.png',fullPage:true});
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'03-curriculo-top.png'});
 // reabrir: rascunho volta
 await p.goto(B+'/escritorio/rav/curriculo?cliente=maria-1');await p.waitForFunction(()=>document.querySelectorAll('#cvExperience .cv-row').length===3);
 ok(true,'reabrir o cliente traz o rascunho');
 // RAV: botão dentro da ficha
 await p.goto(B+'/escritorio/rav?cliente=maria-1&seccao=documentos');await p.waitForSelector('#clientCv:not([hidden])');
 ok((await p.getAttribute('#clientCv','href')).includes('cliente=maria-1'),'botão «Novo currículo» na ficha RAV');
 await p.screenshot({path:S+'04-rav-docs.png',fullPage:false});
 // Pessoa de fora do RAV (só no Escritório)
 await p.goto(B+'/escritorio/rav/curriculo');await p.waitForSelector('.cv-tpl canvas');
 await p.fill('#cvFind','joão');await p.click('[data-pick="joao-2"]');await p.waitForFunction(()=>document.querySelector('[name="person.lastName"]').value);
 await p.selectOption('[name="person.salutation"]','Herr');await p.selectOption('[name="area"]','logistik');
 ok(await p.inputValue('#cvJob')==='Lagermitarbeiter','função automática no masculino');
 let dialogs=0;p.on('dialog',d=>{dialogs++;d.dismiss()});
 await p.click('[data-out=cv][data-do=download]');await p.waitForSelector('#cvStatus:has-text("guardado na ficha")',{timeout:15000});
 const st=await R2('trennlux/office/state.json');ok(st.documents.some(d=>d.client==='joao-2'&&/Lebenslauf/.test(d.name)),'PDF nos documentos do Escritório');
 // Pessoa nova
 await p.click('#cvNewPerson');await p.fill('[name="person.firstName"]','Ana');await p.fill('[name="person.lastName"]','Teste');await p.fill('[name="person.phone"]','078 111 22 33');
 await p.click('[data-out=cv][data-do=download]');await p.waitForSelector('#cvStatus:has-text("criado no Escritório")',{timeout:15000});
 ok(dialogs===0,'nenhuma pergunta antes de guardar');
 const st2=await R2('trennlux/office/state.json');const ana=Object.values(st2.clients).find(x=>/Ana/.test(x.name));ok(ana&&st2.documents.some(d=>d.client===ana.id),'pessoa nova criada no Escritório ('+ana?.redeNo+') com o PDF');
 ok(!errs.filter(e=>!/422/.test(e)).length,'sem erros na consola (fora o 422 esperado do e-mail): '+errs.join(' | '));
 await b.close();
})();
