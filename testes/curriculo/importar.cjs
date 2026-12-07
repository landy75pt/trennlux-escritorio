// Importar currículo antigo (PDF + foto) com a IA simulada; guardar automático; carta espontânea.
// Correr depois do e2e.cjs (usa o cv-anthrazit.pdf que ele cria em SHOTS). Servidor: IA_SIMULADA=/tmp/ia.json node testes/salao/servidor.mjs
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
(async()=>{
 // Começa limpo: ficha RAV da maria-1 sem documentos e sem rascunho.
 const put=(k,v)=>fetch(I+encodeURIComponent(k),{method:'PUT',body:JSON.stringify(v)});
 const m=await R2('trennlux/clients/maria-1');m.docs=[];await put('trennlux/clients/maria-1',m);await put('trennlux/cv/maria-1.json',null);
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 let dialogs=0;p.on('dialog',d=>{dialogs++;d.dismiss()});
 await p.goto(B+'/escritorio/rav/curriculo?cliente=maria-1');
 await p.waitForFunction(()=>document.querySelector('[name="person.firstName"]').value==='Maria');
 await p.screenshot({path:S+'01-topo.png'});
 ok(await p.locator('[data-show=license]').isHidden(),'categoria da carta escondida quando «Não»');
 // importar: PDF com texto + foto
 await p.setInputFiles('#cvImportFile',[S+'cv-anthrazit.pdf',__dirname+'/foto-teste.jpg']);
 await p.waitForSelector('#cvImportResult:not([hidden])',{timeout:20000});
 const calls=JSON.parse(fs.readFileSync(process.env.IA_SIMULADA||'/tmp/ia.json'));const last=calls.at(-1);
 ok(/Lebenslauf \(Text\)/.test(last.text)&&/Maria/.test(last.text),'texto do PDF enviado à IA');
 ok(last.images.length===1&&/^data:image\/jpeg/.test(last.images[0]),'foto enviada à IA como imagem');
 ok(await p.inputValue('[name="person.nationality"]')==='Portugiesisch','nacionalidade preenchida');
 ok(/Ausweis C/.test(await p.inputValue('[name="person.permit"]')),'autorização C preenchida');
 ok(await p.inputValue('[name="person.phone"]')==='079 123 45 67','telefone da ficha mantido');
 ok(await p.locator('[data-show=license]').isVisible()&&await p.inputValue('[name="person.licenseCat"]')==='B','carta de condução B');
 ok(await p.locator('#cvExperience .cv-row').count()===3,'3 empregos importados');
 const firstCo=await p.locator('#cvExperience .cv-row [data-f=company]').first().inputValue();ok(firstCo==='Clean Service AG','emprego atual em primeiro');
 ok(await p.locator('#cvEducation .cv-row').count()===2,'2 formações');
 ok(await p.locator('#cvLanguages .cv-row').count()===3,'3 línguas');
 const res=await p.textContent('#cvImportResult');console.log('   '+res.replace(/\s+/g,' ').slice(0,300));
 ok(/Telefone/.test(res)&&/Nível de Deutsch/.test(res),'diferenças listadas (telefone e nível de alemão)');
 await p.locator('#cvImportResult').screenshot({path:S+'02-importado.png'});
 await p.locator('#cvImportResult li:has-text("Deutsch") button').click();
 ok(await p.locator('#cvLanguages .cv-row [data-f=level]').first().inputValue()==='Mittlere Kenntnisse (B1)','nível alterado ao escolher o do currículo antigo');
 // importar outra vez: nada duplicado
 await p.setInputFiles('#cvImportFile',[__dirname+'/foto-teste.jpg']);
 await p.waitForFunction(()=>/nada de novo|não trouxe/i.test(document.querySelector('#cvImportResult').textContent));
 ok(await p.locator('#cvExperience .cv-row').count()===3,'segunda importação não duplica');
 // acrescentar emprego novo
 await p.click('#cvAddExperience');ok(await p.locator('#cvExperience .cv-row').count()===4,'dá para acrescentar empresa nova');
 await p.locator('#cvExperience .cv-row').last().locator('[data-remove]').click();
 await p.screenshot({path:S+'03-ecra-inteiro.png',fullPage:true});
 // guardar automático
 await p.click('[data-out=cv][data-do=preview]');await p.waitForFunction(()=>/guardado na ficha/.test(document.querySelector('#cvStatus').textContent),null,{timeout:20000});
 let rec=await R2('trennlux/clients/maria-1');ok(rec.docs.length===1&&rec.docs[0].kind==='Lebenslauf','ver o currículo guardou-o sozinho na ficha');
 const f1=rec.docs[0].file.id;
 await p.click('[data-out=cv][data-do=download]');await p.waitForTimeout(1500);
 rec=await R2('trennlux/clients/maria-1');ok(rec.docs.length===1&&rec.docs[0].file.id===f1,'mesmo PDF não é guardado duas vezes');
 await p.fill('[name="person.town"]','Zürich-Altstetten');await p.waitForTimeout(300);
 await p.click('[data-out=cv][data-do=preview]');await p.waitForTimeout(2500);
 rec=await R2('trennlux/clients/maria-1');ok(rec.docs.length===1&&rec.docs[0].file.id!==f1,'versão nova substitui a anterior');
 // carta espontânea
 await p.check('[name="letter.mode"][value=spontan]');
 ok(await p.locator('.cv-recipient').isHidden(),'campos da empresa escondidos na carta espontânea');
 const lt=await p.inputValue('#cvLetterText');ok(/spontan/.test(lt)&&/Sehr geehrte Damen und Herren/.test(await p.evaluate(()=>letterSalutation())),'texto de candidatura espontânea');
 await p.click('[data-out=letter][data-do=preview]');await p.waitForTimeout(2500);
 rec=await R2('trennlux/clients/maria-1');ok(rec.docs.some(d=>d.kind==='Bewerbungsschreiben'),'carta guardada sozinha na ficha');
 const lb=await p.evaluate(async()=>Array.from(await buildLetter()));fs.writeFileSync(S+'carta-espontanea.pdf',Buffer.from(lb));
 await p.locator('#cv-s10').screenshot({path:S+'04-carta.png'});
 // destinatário: Firma / Frau / Herr / nada
 await p.check('[name="letter.mode"][value=company]');
 ok(await p.inputValue('[name="letter.contactSalutation"]')==='Firma'&&await p.locator('[data-show=contact]').isHidden(),'carta dirigida à firma por defeito, sem pessoa');
 await p.selectOption('[name="letter.contactSalutation"]','Herr');await p.fill('[name="letter.contact"]','Meier');
 ok(await p.evaluate(()=>letterSalutation())==='Sehr geehrter Herr Meier','com «Herr» a carta é dirigida ao Sr. Meier');
 await p.selectOption('[name="letter.contactSalutation"]','');
 ok(await p.evaluate(()=>letterSalutation())==='Sehr geehrte Damen und Herren'&&await p.locator('[data-show=contact]').isHidden(),'com «nada» a saudação é geral');
 // Fechar e gravar
 ok(!(await p.locator('.cv-intro, .cv-back').count()),'sem a frase do topo nem o «← RAV Assist»');
 await p.fill('[name="person.town"]','Zürich');await p.waitForTimeout(300);
 await p.click('#cvClose');await p.waitForURL('**/escritorio/rav?cliente=maria-1**',{timeout:20000});
 rec=await R2('trennlux/clients/maria-1');const dr=await R2('trennlux/cv/maria-1.json');
 ok(rec.docs.filter(d=>d.kind==='Lebenslauf').length===1&&dr.person.town==='Zürich'&&dr.letter.contactSalutation==='','«Fechar e gravar» grava o rascunho e o currículo na ficha e volta à ficha');
 await p.goto(B+'/escritorio/rav/curriculo?cliente=maria-1');await p.waitForFunction(()=>document.querySelector('[name="person.firstName"]').value==='Maria');
 // pessoa nova: cria cliente sem perguntar
 await p.click('#cvNewPerson');await p.fill('[name="person.firstName"]','Ana');await p.fill('[name="person.lastName"]','Teste Nova');await p.fill('[name="person.phone"]','079 000 00 00');
 await p.click('[data-out=cv][data-do=preview]');await p.waitForFunction(()=>/criado no Escritório/.test(document.querySelector('#cvStatus').textContent),null,{timeout:20000});
 const st=await R2('trennlux/office/state.json');const ana=Object.values(st.clients).find(x=>x.name==='Ana Teste Nova');
 ok(ana&&(ana.attachments||ana.documents||[]).length!==undefined,'cliente novo criado no Escritório: n.º '+(ana&&ana.redeNo));
 ok(dialogs===0,'nenhuma pergunta (diálogo) apareceu');
 await p.screenshot({path:S+'05-fim.png'});
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
