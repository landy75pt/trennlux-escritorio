function exStandaloneDocument(lines){
 const text=exNorm(lines.slice(0,20).map(l=>l.text).join(' '));
 if(/\b(kontoauszug|extrato|releve de compte|account statement|debit credit|belastung gutschrift|saldo inicial|anfangssaldo)\b/.test(text))return false;
 return /\b(kassenbon|quittung|recibo|fatura recibo|factura recibo|receipt|rechnungsnummer|fatura n|rechnung nr|invoice number|facture no)\b/.test(text)&&/\b(total|gesamtbetrag|rechnungsbetrag|ttc|summe)\b/.test(exNorm(lines.map(l=>l.text).join(' ')));
}
function exDocumentIdentity(lines){
 const text=exNorm(lines.map(l=>l.text).join(' '));
 const types=[
  [/\b(lohnabrechnung|salairabrechnung|folha de salario|fiche de salaire|payslip)\b/,'Folha de salário'],
  [/\b(lohnausweis|certificat de salaire|certificado de salario)\b/,'Certificado de salário'],
  [/\b(gutschrift|note de credit|nota de credito|credit note)\b/,'Nota de crédito'],
  [/\b(kassenbon|kassenzettel|quittung|recibo|receipt|ticket de caisse)\b/,'Talão ou recibo'],
  [/\b(rechnung|rechnungsnummer|invoice|facture|fatura|factura)\b/,'Fatura'],
  [/\b(police d assurance|versicherungspolice|apolice)\b/,'Apólice de seguro']
 ];
 const title=lines.slice(0,5).map(l=>l.text.trim()).find(t=>t.length>=3&&/\p{L}/u.test(t))||'Documento';
 const party=lines.slice(0,12).map(l=>l.text.trim()).find(t=>/^[\p{L}][\p{L}&'. -]{1,58}\s(?:AG|GmbH|SA|Sàrl|SAGL|Ltd)$/u.test(t))||'';
 return {title:(types.find(([pattern])=>pattern.test(text))?.[1]||title).slice(0,100),party};
}
function exSupportPage(lines,year,ocr,confidence){
 const text=lines.map(l=>l.text).join('\n'),totals=new Set(),dates=new Set();
 for(const line of lines){
  if(/\b(grand total|gesamtbetrag|rechnungsbetrag|total(?: ttc)?|endsumme|zu bezahlen|betrag inkl|auszahlungsbetrag|nettolohn|salario liquido|net a payer)\b/i.test(line.text)&&!/subtotal|sub.total|mwst|iva|vat|rabatt|zwischensumme/i.test(line.text)){
   const m=[...line.text.matchAll(exMoneyPattern)].at(-1);if(m)totals.add(exParseMoney(m[0]));
  }
  for(const d of line.text.matchAll(/\b(\d{4}-\d\d-\d\d|\d{1,2}[./]\d{1,2}[./](?:\d{4}|\d{2}))\b/g)){const date=exReadDate(d[1],year);if(date)dates.add(date)}
 }
 const reference=text.match(/\b(?:invoice|rechnung|fatura|facture|referenz|reference)(?:s?nummer|s?nr\.?|[\t ]+(?:n[.º°o]+|nr\.?|no\.?|number|num[eé]ro))?[\t ]*[:#-]?[\t ]*([A-Z\d][\w./-]{2,})/i)?.[1]||'';
 return {rows:[],sample:text,ocr,issue:!text.trim()?'Documento ilegível.':ocr&&confidence<82?'Conferir a leitura do documento.':'',
  document:{...exDocumentIdentity(lines),cents:totals.size===1?[...totals][0]:null,dates:[...dates].slice(0,12),ref:/\d/.test(reference)?reference:'',ibans:exIbans(text),text:text.slice(0,1200)}};
}
function exLinkDocuments(s,p){
 const available=p.rows.filter(r=>!r.excluded),byAmount=new Map(),candidates=new Map();
 for(const r of p.rows)delete r.document;
 for(const r of available){const list=byAmount.get(r.cents)||[];list.push(r);byAmount.set(r.cents,list)}
 for(const f of Object.values(p.files))if(f.kind==='support')for(const [pg,page] of Object.entries(f.pages)){
  const d=page.document;if(!d)continue;delete d.row;
  if(page.issue&&!page.checked||!d.cents)continue;
  const ids=(byAmount.get(d.cents)||[]).filter(r=>{
   const facts=exFeatures(r),ref=exNorm(d.ref),source=exNorm(d.text);
   const refHit=ref.length>=4&&(facts.ref===ref||exContains(facts.text,ref));
   const iban=facts.ibans.some(i=>d.ibans.includes(i)),merchant=facts.name&&exContains(source,facts.name);
   return refHit||d.dates.includes(r.date)&&(iban||merchant);
  });
  if(ids.length!==1)continue;
  const row=ids[0],list=candidates.get(row.id)||[];list.push({d,file:f.id,page:Number(pg)});candidates.set(row.id,list);
 }
 for(const r of available){const matches=candidates.get(r.id);if(matches?.length===1){
  const {d,file,page}=matches[0];d.row=r.id;r.document={file,page,text:d.text};
 }}
}
function exClassifyDocuments(s,p){
 const history=new Map();
 for(const project of Object.values(s.projects))for(const f of Object.values(project.files))for(const page of Object.values(f.pages)){
  const d=page.document;
  if(!d?.confirmed||!d.account||!s.accounts[d.account])continue;
  for(const key of [d.party&&'party/'+exNorm(d.party),...(d.ibans||[]).map(i=>'iban/'+i)].filter(Boolean)){
   const k=d.title+'/'+key,choices=history.get(k)||new Set();choices.add(d.account);history.set(k,choices);
  }
 }
 for(const f of Object.values(p.files))for(const page of Object.values(f.pages)){
  const d=page.document;if(!d||d.confirmed)continue;
  const row=d.row&&p.rows.find(r=>r.id===d.row);
  const counter=row&&(row.direction==='out'?row.soll:row.haben);
  d.account='';d.basis='';
  if(page.issue&&!page.checked)continue;
  if(counter&&!row.review&&!row.classificationReview){d.account=counter;d.basis='Movimento associado';continue}
  const choices=new Set();
  for(const key of [d.party&&'party/'+exNorm(d.party),...(d.ibans||[]).map(i=>'iban/'+i)].filter(Boolean)){
   for(const n of history.get(d.title+'/'+key)||[])choices.add(n);
  }
  if(choices.size===1){d.account=[...choices][0];d.basis='Histórico documental confirmado';continue}
  if(choices.size>1)continue;
  // The counter-account describes the document. No bank entry is created.
  const proposal=exSuggest(s,{description:d.text,direction:'out',cents:d.cents,date:d.dates?.[0],reference:d.ref},p);
  if(proposal.soll&&proposal.haben&&!proposal.classificationReview&&proposal.partyScope!=='employee'){
   d.account=proposal.soll;d.basis='Texto do documento · '+proposal.reason;
  }
 }
}
function exCompanySchema(s){
 if(s.exSchema>=3)return;
 const ensure=(role,code,label)=>{
  const named=Object.entries(s.accounts).filter(([,a])=>exNorm(a.label)===exNorm(label));
  if(named.length===1)s.roles[role]=named[0][0];
  else if(!s.accounts[code]){s.accounts[code]={label,provisional:true};s.roles[role]=code}
 };
 if(!(s.exSchema>=2)){ensure('salary','5000','Salários');ensure('expense','5820','Reembolsos de despesas ao pessoal')}
 // v3: transit account for movements that cancel each other (Helsana). An
 // existing account with another meaning on 1090 is never overwritten; the
 // role then stays empty until it is chosen in the classification settings.
 if(!s.roles.transit)ensure('transit','1090','Conta de transferência · movimentos a anular');
 s.exSchema=3;
}
async function exLoadPeople(bucket,prefix,company,identity,s){
 s.trennlux=/^trennlux(?:\s+(?:transport|transporte|transporte e logistica|gmbh|sarl|ag))*$/.test(exNorm(identity.name));
 s.people=[];
 if(!s.trennlux)return;
 const payroll=await (await bucket.get(prefix+'payroll/companies/'+company+'/state.json'))?.json();
 const wages=new Map();
 for(const versions of Object.values(payroll?.runs||{})){
  const v=payrollValidated(versions);if(!v?.result)continue;
  const list=wages.get(v.employeeId)||[];list.push({month:v.month,cents:v.result.netCents});wages.set(v.employeeId,list);
 }
 for(const e of Object.values(payroll?.employees||{})){
  const ibans=new Set([e,...(e.history||[]).map(h=>h.data||{})].flatMap(x=>exIbans(x.iban)));
  s.people.push({id:e.id,name:e.name,ibans:[...ibans],pay:wages.get(e.id)||[]});
 }
}
function exPublicMerchant(s,r){
 if(r.manual||r.excluded||r.partyScope||r.review||r.soll&&r.haben&&!r.classificationReview)return '';
 const clean=r.description.replace(/^(?:(?:e-banking|zahlung an|zahlung|überweisung an|pagamento a|kartenzahlung|kauf|purchase)\s+)+/i,'');
 const m=clean.match(/^([\p{L}][\p{L}&'. -]{1,58}?\s+(?:AG|GmbH|SA|Sàrl|SAGL|Ltd))\b/u);
 return m&&!/\b(?:IBAN|CH[F]?|Referenz|Ref|Konto|Transfer|Carlos|Silva)\b/i.test(m[1])?m[1].trim():'';
}
