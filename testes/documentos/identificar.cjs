// Identificação automática dos documentos + scanner do pCloud (simulados).
// D=$(mktemp -d); OCR=$(mktemp); PCLOUD_SIMULADO=$D OCR_SIMULADO=$OCR node testes/salao/servidor.mjs &
// PCLOUD_SIMULADO=$D OCR_SIMULADO=$OCR node testes/documentos/identificar.cjs   (SHOTS=pasta guarda capturas)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',K='trennlux/office/state.json';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const D=process.env.PCLOUD_SIMULADO,OCR=process.env.OCR_SIMULADO;
// PDF com texto (como sai de um programa) e PDF digitalizado (só uma imagem JPEG por página).
function pdf(objs){let out=Buffer.from('%PDF-1.4\n');const offs=[];objs.forEach((o,i)=>{offs.push(out.length);out=Buffer.concat([out,Buffer.from((i+1)+' 0 obj\n'),Buffer.isBuffer(o)?o:Buffer.from(o),Buffer.from('\nendobj\n')])});
 const x=out.length;return Buffer.concat([out,Buffer.from('xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+offs.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF')])}
const textPdf=lines=>{const st='BT /F1 14 Tf 60 780 Td 18 TL '+lines.map(l=>'('+l+') Tj T*').join(' ')+' ET';
 return pdf(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>','<< /Length '+st.length+' >>\nstream\n'+st+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'])};
const jpg=fs.readFileSync(path.join(__dirname,'beitragsverfuegung.jpg'));
const scanPdf=()=>{const st='q 595 0 0 842 0 0 cm /Im1 Do Q';
 return pdf(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>','<< /Length '+st.length+' >>\nstream\n'+st+'\nendstream',
  Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n'),jpg,Buffer.from('\nendstream')])])};
(async()=>{
 fs.writeFileSync(OCR,'Sozialversicherungsanstalt Zürich\nHerr\nJose Carlos Fernandes Da Silva\nBahnhofstrasse 5\n8620 Wetzikon\nBeitragsverfügung 2026\nAHV-Nr. 756.1234.5678.97');
 fs.writeFileSync(D+'/01.10.2024_Unterschriftenblatt.pdf',textPdf(['VITA Sammelstiftung','Inkraftsetzung Neuanschluss','Arbeitgeber/Firma: Sauberlux GmbH','Vertragsnummer 95036592','Gueltig ab 01.10.2024','Unser Vorschlag beinhaltet die nachfolgenden Dokumente.']));
 fs.writeFileSync(D+'/Lohnabrechnung 2025-11.pdf',textPdf(['Sauberlux GmbH, Zuerich','Lohnabrechnung November 2025','Herr Rui Lopes','Personal-Nr. 17','Bruttolohn CHF 4500.00','Nettolohn CHF 3890.00']));
 fs.writeFileSync(D+'/Scan_0001.pdf',scanPdf());
 fs.writeFileSync(D+'/IMG_2041.jpg',jpg);
 fs.writeFileSync(D+'/Brief Santos.pdf',textPdf(['Gemeinde Uster','Herr Paulo Santos','Seestrasse 1, 8610 Uster','Ihre Anfrage vom 3. November 2026','Wir bestaetigen den Eingang Ihrer Unterlagen.']));
 fs.writeFileSync(D+'/(312) Arbeitsvertrag.pdf',textPdf(['Arbeitsvertrag','zwischen Sauberlux GmbH','und Herrn Rui Lopes','Beginn 1. Maerz 2025']));
 fs.writeFileSync(D+'/101 Brief.pdf',textPdf(['Steueramt','Ihre Steuererklaerung 2025','Bitte reichen Sie die fehlenden Belege ein.','Freundliche Gruesse']));
 fs.writeFileSync(D+'/Migros.pdf',textPdf(['Migros Bank','Kontoauszug','Saldo per 30.11.2026 CHF 1200.00','Vielen Dank fuer Ihr Vertrauen.','Seite 1 von 1']));
 // Escritório: clientes da REDE e empresas; um documento antigo por identificar já no arquivo.
 const st={visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:'',...await R2(K)};
 Object.assign(st.clients,{a:{id:'a',name:'Fernandes Da Silva Jose Carlos',firstName:'Jose Carlos',lastName:'Fernandes Da Silva',redeNo:'245'},
  sb:{id:'sb',name:'Sauberlux GmbH',town:'Zürich'},rl:{id:'rl',name:'Lopes Rui',redeNo:'312'},p1:{id:'p1',name:'Santos Paulo',redeNo:'101'},p2:{id:'p2',name:'Santos Paulo',redeNo:'188'}});
 const old=textPdf(['Steueramt Kanton Zuerich','Herr Jose Carlos Fernandes Da Silva','Steuererklaerung 2025']);
 await fetch(I+encodeURIComponent('trennlux/files/velho-1'),{method:'PUT',body:old.toString('latin1')});
 st.documents=[{id:'8'.repeat(64),name:'245 Fernandes Steuer 2023.pdf',relativePath:'Clientes/245 Fernandes/2023/245 Fernandes Steuer 2023.pdf',client:null,confidence:'red',date:'2026-11-20T10:00:00.000Z'},
  {id:'7'.repeat(64),name:'245 Lohnausweis.pdf',relativePath:'Arquivo/245 Lohnausweis.pdf',client:null,confidence:'red',date:'2026-11-20T10:00:00.000Z'},{id:'9'.repeat(64),name:'scan_0042.pdf',relativePath:'DOCUMENTOS POR IDENTIFICAR/9999.pdf',client:null,confidence:'red',file:'velho-1',date:'2026-11-20T10:00:00.000Z'}];
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 // 0) Ligar ao pCloud sem link público: autorização OAuth; o token só fica no R2 privado.
 const H={Cookie:'CF_Authorization='+T.carlos,Origin:B,'Sec-Fetch-Site':'same-origin'};
 let r=await fetch(B+'/escritorio/pcloud/ligar',{headers:H,redirect:'manual'});const loc=new URL(r.headers.get('location'));
 ok(loc.origin==='https://my.pcloud.com'&&loc.searchParams.get('client_id')==='AppSimulada1'&&loc.searchParams.get('response_type')==='token','«Ligar ao pCloud» abre a autorização do pCloud');
 r=await fetch(B+'/escritorio/pcloud/token',{method:'POST',headers:{...H,'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({token:'tok-simulado-12345',host:'eapi.pcloud.com',state:'errado'})});
 ok(r.status===422,'autorização com estado errado é recusada');
 r=await fetch(B+'/escritorio/pcloud/token',{method:'POST',headers:{...H,'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({token:'tok-simulado-12345',host:'eapi.pcloud.com',state:loc.searchParams.get('state')})});
 ok(r.ok,'pCloud ligado ('+r.status+')');
 const est=await (await fetch(B+'/escritorio/scanner/estado',{headers:H})).json();
 ok(est.linked&&est.folder==='/'&&!JSON.stringify(est).includes('tok-simulado'),'estado mostra a pasta e nunca o token');
 // 1) Horário de 5 em 5 minutos: vai buscar ao pCloud e identifica sozinho.
 r=await fetch(I+'__cron?c='+encodeURIComponent('*/5 * * * *'));ok(r.ok,'horário automático corre ('+r.status+')');
 let s2=await R2(K);const by=n=>s2.documents.find(d=>d.name===n);
 ok(s2.documents.filter(d=>d.source==='pcloud').length===8,'8 digitalizações importadas do pCloud');
 ok(by('(312) Arbeitsvertrag.pdf')?.client==='rl','«(312) Arbeitsvertrag»: n.º 312 + nome no documento → Rui Lopes');
 ok(!by('101 Brief.pdf')?.client&&by('101 Brief.pdf')?.suggested==='p1'&&/confirma/.test(by('101 Brief.pdf').autoNote),'«101 Brief» sem o nome no documento → só sugestão');
 const sem=s2.documents.find(d=>d.id==='8'.repeat(64)),so=s2.documents.find(d=>d.id==='7'.repeat(64));
 ok(sem?.client==='a','sem original: n.º 245 e nome nas pastas → Fernandes ('+sem?.autoNote+')');
 ok(!so?.client,'sem original e só o n.º 245 (sem nome) → não associa');
 ok(by('01.10.2024_Unterschriftenblatt.pdf')?.client==='sb','Unterschriftenblatt → Sauberlux GmbH');
 ok(by('Lohnabrechnung 2025-11.pdf')?.client==='rl','Lohnabrechnung da Sauberlux para o Rui → ficha do Rui Lopes (pessoa antes da empresa)');
 ok(by('Scan_0001.pdf')?.client==='a'&&/leitura/.test(by('Scan_0001.pdf').autoNote),'PDF digitalizado lido pela IA → Fernandes Da Silva');
 ok(by('IMG_2041.jpg')?.client==='a','foto JPEG lida pela IA → Fernandes Da Silva');
 ok(/^245 \(\d{3}\) - Fernandes Da Silva Jose Carlos/.test(by('IMG_2041.jpg')?.archiveName||''),'nome com o número REDE: '+by('IMG_2041.jpg')?.archiveName);
 ok(!by('Brief Santos.pdf')?.client&&['p1','p2'].includes(by('Brief Santos.pdf')?.suggested),'dois «Santos Paulo» → fica como sugestão ('+by('Brief Santos.pdf')?.autoNote+')');
 ok(!by('Migros.pdf')?.client&&by('Migros.pdf')?.autoChecked,'sem cliente no texto → fica por identificar');
 ok(fs.readFileSync(OCR+'.pedidos','utf8').trim().split('\n').length===2,'só as 2 digitalizações foram à IA (os PDF com texto não)');
 // 2) Segunda passagem: não duplica nada.
 await fetch(I+'__cron?c='+encodeURIComponent('*/5 * * * *'));s2=await R2(K);
 ok(s2.documents.filter(d=>d.source==='pcloud').length===8,'segunda passagem não duplica');
 ok(s2.documents.find(d=>d.id==='9'.repeat(64))?.client==='a','documento antigo por identificar também foi associado (horário)');
 // 3) Ecrã Documentos: estado do scanner e botão «Identificar automaticamente».
 s2.documents.find(d=>d.id==='9'.repeat(64)).client=null;delete s2.documents.find(d=>d.id==='9'.repeat(64)).autoChecked;
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(s2)});
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1600,height:1000},colorScheme:'dark'});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(B+'/escritorio?area=documentos');await p.waitForSelector('office-archive.xp');await p.waitForSelector('#scanStatus span');
 ok(/Scanner pCloud \(pasta da app\): verificado/.test(await p.textContent('#scanStatus')),'estado do scanner: '+await p.textContent('#scanStatus span'));
 await p.click('button[data-act="autoIdent"]');await p.waitForFunction(()=>/Identificação concluída/.test(document.getElementById('message').textContent),null,{timeout:20000});
 ok(/1 associados/.test(await p.textContent('#message')),'botão: '+await p.textContent('#message'));
 ok(await p.locator('office-archive.xp tbody tr').count()===4,'ficam 4 por identificar (Santos, Migros, 101 Brief e 245 Lohnausweis sem nome)');
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:S+'4-identificacao.png'});
 await p.goto(B+'/escritorio?area=clientes&cliente=a');await p.click('#clientProfile button[data-act="explorer"]');await p.waitForSelector('#explorer[open] office-archive.xp');
 ok(await p.locator('#explorer tbody tr').count()===4,'ficha do Fernandes: 4 documentos anexados sozinhos');
 await p.click('#explorer tbody tr:has-text(".jpg")');await p.waitForSelector('#explorer .arc-content img');await p.waitForTimeout(600);
 await p.screenshot({path:S+'5-ficha-anexados.png'});
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
