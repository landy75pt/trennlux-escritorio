// Documentos: carregar vários ficheiros de uma vez e consultar num explorador (pastas, nome, tipo, data, tamanho).
// node testes/salao/servidor.mjs &   depois   node testes/documentos/e2e.cjs   (SHOTS=pasta guarda capturas)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',K='trennlux/office/state.json';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const dir=fs.mkdtempSync('/tmp/docs-');
const pdf=t=>{const o=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const st='BT /F1 22 Tf 72 760 Td ('+t+') Tj ET';let out='%PDF-1.4\n';const offs=[];
 o.forEach((x,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+(x??'<< /Length '+st.length+' >>\nstream\n'+st+'\nendstream')+'\nendobj\n'});
 const x=out.length;return out+'xref\n0 6\n0000000000 65535 f \n'+offs.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF'};
const files={'01.10.2024_Unterschriftenblatt - Sauberlux GmbH.pdf':pdf('Unterschriftenblatt Sauberlux GmbH'),'Kontoauszug 2025-11.pdf':pdf('Kontoauszug 11.2025'),'Lohnabrechnung 2025-10.pdf':pdf('Lohnabrechnung 10.2025'),'Notas.txt':'Teste de texto\n'.repeat(200)};
for(const [n,c] of Object.entries(files))fs.writeFileSync(path.join(dir,n),c);
fs.copyFileSync(path.join(__dirname,'beitragsverfuegung.jpg'),path.join(dir,'Scan 2026-11-28 Beitragsverfuegung.jpg'));files['Scan 2026-11-28 Beitragsverfuegung.jpg']=1;
(async()=>{
 const st={visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:'',...await R2(K)};
 st.clients.a={id:'a',name:'Fernandes Da Silva Jose Carlos',firstName:'Jose Carlos',lastName:'Fernandes Da Silva',redeNo:'245'};
 st.documents=[{id:'1'.repeat(64),name:'Certificado de salário (089).pdf',relativePath:'Arquivo/1993/02/Certificado de salário (089).pdf',client:null,confidence:'red',date:'2026-11-20T10:00:00.000Z'},
  {id:'2'.repeat(64),name:'scan_0042.pdf',relativePath:'Arquivo/Digitalizados/scan_0042.pdf',client:null,confidence:'red',date:'2026-11-20T10:00:00.000Z'},
  {id:'3'.repeat(64),name:'Lohnausweis 2024.pdf',relativePath:'Clientes/245/2024/Lohnausweis 2024.pdf',client:'a',confidence:'green',date:'2026-11-20T10:00:00.000Z'}];
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1600,height:1000},colorScheme:'dark'});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 // 1) Documentos › Por identificar: vários ficheiros de uma vez.
 await p.goto(B+'/escritorio?area=documentos');await p.click('#side nav a[href$="documentos"]').catch(()=>{});
 await p.waitForSelector('office-archive.xp');
 ok(await p.locator('office-archive.xp tbody tr').count()===2,'explorador mostra os 2 por identificar');
 await p.click('button[data-act="attach"]:visible');
 await p.setInputFiles('#attachFile',Object.keys(files).map(n=>path.join(dir,n)));
 ok(await p.locator('#attachList li').count()===5,'lista os 5 ficheiros escolhidos antes de guardar');
 await p.screenshot({path:S+'1-escolher-varios.png'});
 await p.click('#form [type=submit]');await p.waitForFunction(()=>!document.getElementById('dlg').open,null,{timeout:15000});
 let s2=await R2(K);const novos=s2.documents.filter(d=>d.file);
 ok(novos.length===5&&novos.every(d=>d.client===null&&d.size>0),'5 documentos guardados em «Por identificar», com tamanho');
 await p.waitForFunction(()=>document.querySelectorAll('office-archive.xp tbody tr').length===7);
 ok(true,'explorador já mostra os 7');
 // 2) Explorador: colunas, pastas, ordenar, pesquisar, pré-visualizar.
 const heads=await p.$$eval('office-archive.xp thead th',t=>t.map(x=>x.textContent.replace(/[▲▼]/g,'').trim()));
 ok(heads.join('|')==='Nome|Tipo|Data|Tamanho','colunas '+heads.join(', '));
 const folders=await p.$$eval('.xp-tree .xp-folder span',t=>t.map(x=>x.textContent));
 ok(folders.includes('2025')&&folders.includes('Novembro')&&folders.includes('1993'),'pastas por ano e mês: '+folders.join(', '));
 await p.click('.xp-folder:has-text("2025")');
 ok(await p.locator('office-archive.xp tbody tr:not([hidden])').count()===2,'pasta 2025 mostra 2');
 ok(await p.textContent('.xp-path')==='2025','caminho mostra 2025');
 await p.click('.xp-folder:has-text("Todos os documentos")');
 await p.click('th button[data-sort="size"]');
 const sizes=await p.$$eval('office-archive.xp tbody tr:not([hidden])',r=>r.map(x=>Number(x.dataset.size)));
 ok(sizes[0]===Math.max(...sizes),'ordenar por tamanho (maior primeiro)');
 await p.click('th button[data-sort="date"]');
 await p.fill('.xp-search','kontoauszug');
 ok(await p.locator('office-archive.xp tbody tr:not([hidden])').count()===1,'pesquisa encontra o extrato');
 await p.fill('.xp-search','');
 await p.click('office-archive.xp tbody tr:has-text("Sauberlux")');
 await p.waitForSelector('.xp .arc-content iframe',{timeout:10000});
 ok(true,'clicar abre a pré-visualização do PDF ao lado');
 await p.click('office-archive.xp tbody tr:has-text("Beitrags")');await p.waitForSelector('.xp .arc-content img');
 ok(true,'imagem digitalizada pré-visualizada');await p.waitForTimeout(800);
 await p.screenshot({path:S+'2-explorador.png'});
 // 3) Ficha do cliente: botão Explorador e Adicionar documentos (vários).
 await p.goto(B+'/escritorio?area=clientes&cliente=a');
 await p.click('#clientProfile button[data-act="explorer"]');await p.waitForSelector('#explorer[open] office-archive.xp');
 ok(await p.locator('#explorer tbody tr').count()===1,'explorador da ficha mostra o documento do cliente');
 await p.click('#explorer button[data-act="attach"]');
 await p.setInputFiles('#attachFile',[path.join(dir,'Kontoauszug 2025-11.pdf'),path.join(dir,'Notas.txt')]);
 await p.click('#form [type=submit]');await p.waitForFunction(()=>!document.getElementById('dlg').open,null,{timeout:15000});
 await p.waitForFunction(()=>document.querySelectorAll('#explorer tbody tr').length===3);
 s2=await R2(K);const daFicha=s2.documents.filter(d=>d.client==='a');
 ok(daFicha.length===3&&daFicha.some(d=>/^245 \(\d{3}\) - Fernandes Da Silva Jose Carlos - Extrato bancário\.pdf$/.test(d.archiveName||'')),'na ficha: nome com o número REDE ('+daFicha.map(d=>d.archiveName).join(' | ')+')');
 await p.click('#explorer tbody tr:has-text("Extrato")');await p.waitForSelector('#explorer .arc-content iframe');await p.waitForTimeout(1000);
 await p.screenshot({path:S+'3-ficha-explorador.png'});
 await p.click('#xpClose');
 // 4) RAV Assist: vários ficheiros no Bewerbungsdossier.
 const rv={id:'r1',name:'Fernandes Da Silva Jose Carlos',active:true,contract:{start:'2026-01-01'},apps:[],docs:[],rules:[],reports:[],payments:[],areaHistory:[],searchSettings:{canton:'ZH',cities:''}};
 await fetch(I+encodeURIComponent('trennlux/clients/r1'),{method:'PUT',body:JSON.stringify(rv)});
 await p.goto(B+'/escritorio/rav?cliente=r1&seccao=documentos');await p.waitForSelector('#doc',{state:'attached'});
 await p.click('summary:has-text("Adicionar documento")');
 ok(await p.$eval('#doc input[type=file]',i=>i.multiple),'RAV: campo aceita vários ficheiros');
 await p.fill('#doc [name=kind]','Zeugnisse');await p.setInputFiles('#doc input[type=file]',[path.join(dir,'Lohnabrechnung 2025-10.pdf'),path.join(dir,'Notas.txt')]);
 await p.click('#doc button.primary');await p.waitForTimeout(1500);
 const r2=await R2('trennlux/clients/r1');
 ok(r2.docs.length===2&&r2.docs.every(d=>d.kind==='Zeugnisse'&&d.file?.id&&d.file.size>0&&d.date),'RAV: 2 documentos guardados de uma vez');
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
