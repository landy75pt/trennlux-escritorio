// Payroll documents use integer Rappen throughout. Formatting is confined to output.
function payrollJournal12(firstDay, monthly) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(firstDay)) throw Error('Indica a data de início da baixa.');
  const [year, month] = firstDay.split('-').map(Number);
  const records = new Map();
  for (const record of monthly) {
    const period = record.month || record.period;
    if (records.has(period)) throw Error('Existe mais de um valor de referência para o mesmo mês.');
    records.set(period, record.grossCents);
  }
  const rows = Array.from({length:12}, (_, i) => {
    const period = new Date(Date.UTC(year, month - 13 + i, 1)).toISOString().slice(0,7);
    const grossCents = records.get(period);
    return {period, grossCents: Number.isSafeInteger(grossCents) ? grossCents : null};
  });
  const complete = rows.every(row => row.grossCents !== null);
  const totalCents = complete ? rows.reduce((n,row) => n + row.grossCents, 0) : null;
  return {rows,totalCents,averageCents:complete ? Math.round(totalCents / 12) : null,complete};
}
const payrollDocMoney = n => Number.isSafeInteger(n) ? (n/100).toLocaleString('de-CH',{minimumFractionDigits:2,maximumFractionDigits:2}) : '—';
const payrollDocDate = s => /^\d{4}-\d{2}-\d{2}/.test(s||'') ? s.slice(0,10).split('-').reverse().join('.') : '';
function payrollDocVersions(runs, employeeId, year) {
  const versions = new Map();
  for (const r of runs || []) {
    const period = r.period || r.month;
    const eid = r.employeeId || r.employee?.id;
    if (!eid || (employeeId && eid !== employeeId) || (year && !period?.startsWith(year+'-'))) continue;
    if (!['validated','valid','validado','final'].includes(r.status) || !r.result) continue;
    const key = eid+'|'+period, previous = versions.get(key);
    if (!previous || Number(previous.version) < Number(r.version)) versions.set(key,r);
  }
  return [...versions.values()].sort((a,b)=>(a.period||a.month).localeCompare(b.period||b.month));
}
function payrollDocModel(kind,data) {
  const run = data.run || {}, result = run.result || {};
  const company = run.company || data.company || {}, emp = run.employee || data.employee || {};
  const cfg = run.settings || run.config || data.config || {}, settings = cfg.document || cfg;
  const period = data.period || run.period || run.month || '', year=period.slice(0,4);
  const institution = kind === 'Beitragsabrechnung';
  const runs = payrollDocVersions(Array.isArray(data.runs) ? data.runs : Object.values(data.runs||{}).flat(),institution?null:emp.id,year);
  const m = {kind, company,emp,cfg:settings,period,blocks:[],title:kind};
  const line = v => { if(v) m.blocks.push({type:'line',value:String(v)}) };
  const heading = v => m.blocks.push({type:'heading',value:v});
  const table = (headers,rows) => m.blocks.push({type:'table',headers,rows});
  const summary = (k,n) => m.blocks.push({type:'total',value:k,amount:payrollDocMoney(n)});
  const employeeText = [emp.name || [emp.firstName,emp.lastName].filter(Boolean).join(' '),emp.address || emp.street,[emp.postcode||emp.zip,emp.town||emp.city].filter(Boolean).join(' ')].filter(Boolean);
  if(!institution) employeeText.forEach(line);
  if(kind==='Lohnabrechnung') {
    line(period + (run.version?' · Version '+run.version:''));
    if(!['validated','valid','final','validado'].includes(run.status)) heading('Entwurf');
    table(['Lohnart','Betrag CHF'],(result.lines||[]).filter(l=>!['expenses','advance'].includes(l.code)).map(l=>[l.label,payrollDocMoney(l.amountCents)]));
    summary('Bruttolohn CHF',result.grossCents);
    table(['Abzug','Basis CHF','Arbeitnehmer CHF'],(result.costs||[]).filter(c=>c.employeeCents!==0).map(c=>[c.label,payrollDocMoney(c.baseCents),payrollDocMoney(c.employeeCents)]));
    summary('Nettolohn CHF',result.netCents);
    const other = (result.lines||[]).filter(l=>['expenses','advance'].includes(l.code));
    if(other.length) table(['Auszahlungskorrektur','Betrag CHF'],other.map(l=>[l.label,payrollDocMoney(l.amountCents)]));
    summary('Auszahlungsbetrag CHF',result.payoutCents);
    const payments = run.input?.splitPayments || result.payments || [];
    if(payments.length) table(['Teilzahlung','Betrag CHF'],payments.map((p,i)=>[p.recipient||p.name||String(i+1),payrollDocMoney(p.amountCents)]));
  } else if (['Versicherungsbericht','Taggeldnachweis'].includes(kind)) {
    const a = data.absence || {};
    const start = a.start || a.startDate || a.from, end = a.end || a.endDate || a.to;
    line([a.type==='Unfall'||a.type==='accident'||a.kind==='accident'?'Unfall':'Krankheit',start&&('Beginn '+payrollDocDate(start)),end&&('Ende '+payrollDocDate(end))].filter(Boolean).join(' · '));
    if(a.reference)line('Schadennummer '+a.reference);
    if(a.firstBenefitDate)line('Erster versicherter Tag '+payrollDocDate(a.firstBenefitDate));
    const pct = a.incapacity ?? a.incapacityPercent ?? a.percent;
    if(pct!=null) line('Arbeitsunfähigkeit '+pct+' %');
    if((a.waitDays??a.waitingDays??a.wartefristDays)!=null) line('Wartefrist '+(a.waitDays??a.waitingDays??a.wartefristDays)+' Tage');
    if(Number.isSafeInteger(a.dailyBenefitCents??a.dailyAllowanceCents??a.taggeldCents)) line('Taggeld pro Tag CHF '+payrollDocMoney(a.dailyBenefitCents??a.dailyAllowanceCents??a.taggeldCents));
    const history=payrollDocVersions(Array.isArray(data.runs)?data.runs:[],emp.id).map(r=>({month:r.month||r.period,grossCents:r.result.grossCents}));
    if(kind==='Taggeldnachweis'){
      const byCase=[];
      for(const r of payrollDocVersions(data.runs||[],emp.id)){
        for(const b of r.result.benefits||[]){
          if(b.caseId!==a.id)continue;
          byCase.push([r.month||r.period,b.days??'—',payrollDocMoney(b.amountCents),b.payer==='insurer'?'Versicherung direkt':b.payer==='employer'?'Arbeitgeber':'Offen']);
        }
        if(r.input?.benefitOverride&&(r.result.benefits||[]).some(b=>b.caseId===a.id))line('Korrektur gemäss Versicherungsabrechnung '+(r.month||r.period)+' · '+(r.input.benefitReference||''));
      }
      heading('Taggeldabrechnungen');
      if(byCase.length)table(['Monat','Tage','Rechnerisch CHF','Auszahlung durch'],byCase);
      else line('Für diesen Fall liegen noch keine validierten Abrechnungen vor.');
    }
    const source=a.journal?.rows || data.history || history;
    const j=payrollJournal12(start,source);
    heading('Lohnjournal der zwölf vorangehenden Kalendermonate');
    table(['Monat','Bruttolohn CHF'],j.rows.map(r=>[r.period,r.grossCents===null?'Nachweis fehlt':payrollDocMoney(r.grossCents)]));
    if(j.complete){summary('Bruttolohn total CHF',j.totalCents);summary('Durchschnittlicher Monatslohn CHF',j.averageCents)}
    else line('Unvollständiger Nachweis. Der Durchschnitt kann erst nach Ergänzung aller Monate berechnet werden.');
  } else if(kind === 'Lohnjournal') {
    line(year); table(['Monat','Bruttolohn CHF','Nettolohn CHF','Auszahlung CHF'],runs.map(r=>[r.month||r.period,...['grossCents','netCents','payoutCents'].map(k=>payrollDocMoney(r.result[k]))]));
    if(runs.length)summary('Bruttolohn total CHF',runs.reduce((n,r)=>n+r.result.grossCents,0));
  } else if(kind === 'Lohnkonto') {
    line(year);
    for(const r of runs){heading(r.month||r.period);table(['Lohnart','Betrag CHF'],[
      ...r.result.lines.map(l=>[l.label,payrollDocMoney(l.amountCents)]),
      ...r.result.costs.filter(c=>c.employeeCents).map(c=>[c.label,payrollDocMoney(-c.employeeCents)])]);summary('Auszahlung CHF',r.result.payoutCents)}
  } else if(kind === 'Beitragsabrechnung') {
    line(year);const totals=new Map();
    for(const r of runs) for(const c of r.result.costs||[]){const t=totals.get(c.code)||{...c,baseCents:0,employeeCents:0,employerCents:0}; t.baseCents+=c.baseCents||0;t.employeeCents+=c.employeeCents;t.employerCents+=c.employerCents;totals.set(c.code,t)}
    table(['Beitrag','Basis CHF','AN CHF','AG CHF','Total CHF'],[...totals.values()].map(c=>[c.label,payrollDocMoney(c.baseCents),payrollDocMoney(c.employeeCents),payrollDocMoney(c.employerCents),payrollDocMoney(c.employeeCents+c.employerCents)]));
  } else throw Error('Tipo de documento desconhecido.');
  if(['Lohnjournal','Lohnkonto','Beitragsabrechnung'].includes(kind) && !runs.length)line('Keine validierten Lohnabrechnungen im gewählten Zeitraum.');
  return m;
}
function payrollDocHeader(m){
  const c=m.company;
  return [c.name||c.companyName,c.address||c.street,[c.postcode||c.zip,c.town||c.city].filter(Boolean).join(' '),c.uid&&('UID '+c.uid)].filter(Boolean);
}
function payrollDocLayout(m){
  const c=m.cfg, align=v=>['left','center','right'].includes(v)?v:'left';
  return {font:c.font==='Verdana'?'Verdana':'Calibri',size:Number(c.size||c.fontSize)===10?10:9,logo:align(c.logoPosition),address:align(c.companyPosition||c.addressPosition)};
}
function payrollDocLogo(m){
  const src=m.company.logo || m.company.logoDataUrl;
  return typeof src==='string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? src : '';
}
function payrollDocumentHTML(kind,data){
  const m=payrollDocModel(kind,data),s=payrollDocLayout(m),logo=payrollDocLogo(m);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const parts=m.blocks.map(b=>{
    if(b.type==='table')return '<table><thead><tr>'+b.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+b.rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    if(b.type==='total')return '<div class="total"><b>'+esc(b.value)+'</b><b>'+esc(b.amount)+'</b></div>';
    return b.type==='heading'?'<h2>'+esc(b.value)+'</h2>':'<p>'+esc(b.value)+'</p>';
  }).join('');
  return '<!doctype html><html lang="de-CH"><meta charset="utf-8"><title>'+esc(kind)+'</title><style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{margin:0;color:#202428;background:white;font:'+s.size+'pt '+s.font+',sans-serif;line-height:1.4}article{max-width:210mm;margin:auto;padding:15mm}header{border-bottom:1px solid #999;padding-bottom:4mm;margin-bottom:5mm}header img{max-width:42mm;max-height:16mm}h1{font-size:1.55em}h2{font-size:1.15em;margin:4mm 0 1mm}p{margin:1mm 0}table{width:100%;border-collapse:collapse;margin:4mm 0;overflow-wrap:anywhere}th,td{text-align:right;padding:1.7mm 1mm;border-bottom:1px solid #ddd}th:first-child,td:first-child{text-align:left}th{background:#f2f3f3}thead{display:table-header-group}tr,.total{break-inside:avoid}.total{display:flex;justify-content:space-between;border-top:1px solid #888;padding:2mm 1mm}h2{break-after:avoid}.document-controls{max-width:210mm;margin:10px auto;display:flex;justify-content:end;gap:6px}.document-controls button{font:inherit;cursor:pointer;background:#fff;border:1px solid #ccc;padding:4px 9px;border-radius:4px}@media print{article{padding:0;max-width:none}.document-controls{display:none}}</style><article><header>'+(logo?'<div style="text-align:'+s.logo+'"><img src="'+logo+'" alt=""></div>':'')+'<div style="text-align:'+s.address+'">'+payrollDocHeader(m).map(esc).join('<br>')+'</div></header><h1>'+esc(kind)+'</h1>'+parts+'</article></html>';
}
async function payrollCertificate(data) {
  const year=String(data.period||'').slice(0,4), employee=data.employee||{};
  const runs=payrollDocVersions(data.runs,employee.id,year);
  if (!employee.id || !runs.length)throw Error('O Lohnausweis exige pelo menos um mês validado para este funcionário.');
  const response=await fetch('/escritorio/form11.pdf',{credentials:'same-origin'});
  if(!response.ok)throw Error('Não foi possível abrir o formulário 11 da ESTV.');
  return payrollCertificateBytes(await response.arrayBuffer(),data,runs);
}
function payrollActiveCertificate(data,runs){
  const ids=runs.map(r=>r.id), closure=data.closures?.at(-1);
  if(closure?.status!=='validated'||closure.confirmSimple!==true||!Array.isArray(closure.revisionIds))return null;
  return ids.length===closure.revisionIds.length&&ids.every((id,i)=>id&&id===closure.revisionIds[i])?closure:null;
}
function payrollCloseCertificate(){
  const data=payDocData(),e=payEmployee(),company=payCompany(),year=pay.month.slice(0,4);
  const all=payrollDocVersions(data.runs,e.id,year);
  if(!all.length)throw Error('É necessário validar as folhas do período.');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
  const from=e.startDate>year+'-01-01'?e.startDate:year+'-01-01';
  const to=e.endDate&&e.endDate<year+'-12-31'?e.endDate:year+'-12-31';
  const terms='Confirmo as datas e os dados pessoais atuais, que todas as prestações do ano figuram nas folhas validadas, que os campos F e G e as rubricas 2 a 6, 13 a 15 não se aplicam e que não houve prestações da seguradora pagas diretamente ao funcionário.';
  modal('Fecho anual · Lohnausweis '+year,field('from','Von',from,'date','required')+field('to','Bis',to,'date','required')+field('signer','Verantwortliche Person',company.contactPerson||'','text','required')+field('place','Ort',company.town||'','text','required')+field('issuedOn','Ausstellungsdatum',today,'date','required max="'+today+'"')+'<label class="wide"><span><input type="checkbox" name="confirm" required> '+terms+'</span></label>',async values=>{
    if(values.confirm!=='on')throw Error('Confirma os dados para fechar o ano.');
    await payWrite('certificateClose',{employeeId:e.id,year:Number(year),from:values.from,to:values.to,place:values.place,signer:values.signer,issuedOn:values.issuedOn,confirmSimple:true,revisionIds:all.map(r=>r.id)});
  });
}
async function payrollCertificateBytes(template,data,runs) {
  const closure=payrollActiveCertificate(data,runs),year=String(data.period).slice(0,4),emp=closure?.employee||runs.at(-1).employee||data.employee,c=closure?.company||runs.at(-1).company||data.company;
  const doc=await PDFLib.PDFDocument.load(template);
  doc.setTitle('Lohnausweis '+year+(closure?'':' – Entwurf'));
  const form=doc.getForm();
  const fill=(name,v)=>{if(v!==undefined&&v!==null&&v!=='')form.getTextField(name).setText(String(v))};
  form.getCheckBox('OptionKreuzOhneRahmen_A').check();
  fill('TextLinks_D',year);fill('AHVLinks_C',emp.ahv||emp.ahvNumber);
  fill('TextLinks_C-GebDatum',payrollDocDate(emp.dob||emp.birthDate));
  fill('TextMehrzeiligLinks_Empfaenger',[emp.name,emp.address||emp.street,[emp.postcode,emp.town].filter(Boolean).join(' ')].filter(Boolean).join('\n'));
  fill('TextMehrzeiligLinks_Bestaetigung',[c.name,c.address||c.street,[c.postcode,c.town].filter(Boolean).join(' '),closure?.signer||c.contactPerson,c.phone].filter(Boolean).join('\n'));
  const lineSum=(codes)=>runs.reduce((sum,r)=>sum+r.result.lines.filter(l=>codes.includes(l.code)).reduce((n,l)=>n+l.amountCents,0),0);
  const costSum=(codes)=>runs.reduce((sum,r)=>sum+r.result.costs.filter(l=>codes.includes(l.code)).reduce((n,l)=>n+l.employeeCents,0),0);
  const chf=cents=>Math.round(cents/100);
  const regular=chf(lineSum(['monthly','hourly','overtime','vacation','holiday','absence','sickPay','accidentPay','family','thirteenth']));
  const benefit=chf(lineSum(['ktg','uvg']));
  const social=chf(costSum(['AHV','IV','EO','ALV','ALV2','NBU'])),pension=chf(costSum(['BVG']));
  fill('DezZahlNull_1',regular);
  if(benefit){fill('DezZahlNull_7',benefit);fill('TextLinks_7-Art','Kranken- / Unfalltaggelder')}
  fill('DezZahlNull_8',regular+benefit);fill('DezZahlNull_9',social);
  fill('DezZahlNull_10_1',pension);fill('DezZahlNull_11',regular+benefit-social-pension);
  const qst=chf(costSum(['QST']));if(qst)fill('DezZahlNull_12',qst);
  if(closure){
    fill('TextLinks_E-von',payrollDocDate(closure.from));fill('TextLinks_E-bis',payrollDocDate(closure.to));
    fill('TextLinks_I',closure.place+', '+payrollDocDate(closure.issuedOn));
  }else{
    fill('TextLinks_15_1','ENTWURF – '+runs.length+' Lohnmonat(e) berücksichtigt.');
    fill('TextLinks_15_2','Bezugsdauer, Nebenleistungen, Spesen und Bemerkungen prüfen.');
  }
  form.updateFieldAppearances(await doc.embedFont(PDFLib.StandardFonts.Helvetica));
  if(closure)form.flatten();
  return doc.save();
}
// Canvas paints local Calibri/Verdana, including Swiss number separators and Unicode names.
// The PDF uses A4 pages and repeats table headers after page breaks.
async function payrollReportBytes(m) {
  const doc=await PDFLib.PDFDocument.create(),s=payrollDocLayout(m),logoSrc=payrollDocLogo(m);
  doc.setTitle(m.kind);doc.setAuthor(m.company.name||'');
  let logo;
  if(logoSrc){logo=new Image();logo.src=logoSrc;await logo.decode()}
  const W=595.28,H=841.89,margin=46,right=W-margin,width=right-margin,unit=2.5;
  let page,ctx,y,number=0;
  const setFont=(bold,size=s.size)=>{ctx.font=(bold?'bold ':'')+size+'px "'+s.font+'", sans-serif'};
  function write(value,x,top,align='left',bold=false,size=s.size){
    setFont(bold,size);ctx.fillStyle='#24282b';ctx.textAlign=align;ctx.fillText(String(value??''),x,top);
  }
  function rule(top){ctx.strokeStyle='#bdc3c6';ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(margin,top);ctx.lineTo(right,top);ctx.stroke()}
  function wrap(value,maxWidth,bold=false){
    setFont(bold);const out=[];let line='';
    for(const c of String(value??'')){
      if(c==='\n'){out.push(line);line='';continue}
      if(line && ctx.measureText(line+c).width>maxWidth){
        const split=line.lastIndexOf(' ');out.push(split>0?line.slice(0,split):line);line=(split>0?line.slice(split+1):'')+c;
      }else line+=c;
    }
    return [...out,line];
  }
  function begin(){
    page=document.createElement('canvas');page.width=Math.ceil(W*unit);page.height=Math.ceil(H*unit);
    ctx=page.getContext('2d');ctx.scale(unit,unit);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.textBaseline='top';number++;y=margin;
    const xpos=a=>a==='right'?right:a==='center'?W/2:margin;
    if(logo){const scale=Math.min(118/logo.width,42/logo.height),w=logo.width*scale,h=logo.height*scale;
      ctx.drawImage(logo,xpos(s.logo)-(s.logo==='center'?w/2:s.logo==='right'?w:0),y,w,h);y+=h+5}
    for(const h of payrollDocHeader(m))for(const l of wrap(h,width)){write(l,xpos(s.address),y,s.address);y+=s.size+3}
    y+=7;rule(y);y+=12;write(m.kind,margin,y,'left',true,s.size*1.6);y+=s.size*1.6+11;
  }
  async function finish(){rule(H-37);write(String(number),right,H-29,'right');const image=await doc.embedPng(page.toDataURL('image/png'));doc.addPage([W,H]).drawImage(image,{x:0,y:0,width:W,height:H})}
  async function room(h){if(y+h<H-48)return false;await finish();begin();return true}
  function tableRow(values,widths,head){
    const cols=values.map((v,i)=>wrap(v,widths[i]-8,head)),h=Math.max(...cols.map(c=>c.length))*(s.size+3)+6;
    return {h,draw(){if(head){ctx.fillStyle='#f1f2f3';ctx.fillRect(margin,y,width,h)}let x=margin;
      cols.forEach((lines,i)=>{lines.forEach((t,j)=>write(t,i===0?x+3:x+widths[i]-3,y+3+j*(s.size+3),i===0?'left':'right',head));x+=widths[i]});y+=h;rule(y)}};
  }
  begin();
  for(const b of m.blocks){
    if(b.type==='table'){
      const n=b.headers.length,first=n===2?.65:n===3?.46:.3;
      const widths=[width*first,...Array(n-1).fill(width*(1-first)/(n-1))];
      const header=tableRow(b.headers,widths,true);await room(header.h+24);header.draw();
      for(const row of b.rows){const draw=tableRow(row,widths,false);if(await room(draw.h))header.draw();draw.draw()}y+=8;
    }else if(b.type==='total'){
      await room(23);rule(y);y+=4;write(b.value,margin+2,y,'left',true);write(b.amount,right-2,y,'right',true);y+=18;
    }else{
      const heading=b.type==='heading';if(heading){await room(33);y+=4}
      for(const l of wrap(b.value,width,heading)){await room(s.size+5);write(l,margin,y,'left',heading);y+=s.size+5}
    }
  }
  await finish();return doc.save();
}
async function payrollDocument(kind,data,action='preview'){
  if(!['preview','pdf','print'].includes(action))throw Error('Ação de documento inválida.');
  const isDraft=kind==='Lohnausweis'&&!payrollActiveCertificate(data,payrollDocVersions(data.runs,data.employee?.id,String(data.period).slice(0,4)));
  const filename=(isDraft?'Lohnausweis-Entwurf':kind)+'-'+String(data.period||'')+'.pdf';
  // Open synchronously to preserve the browser's user gesture on iOS.
  const win=action==='pdf'?null:window.open('','_blank');
  if(action!=='pdf'&&!win)throw Error('Permite a abertura da janela do documento.');
  if(win)win.opener=null;
  try{
    if(kind!=='Lohnausweis'){
      const font=payrollDocLayout(payrollDocModel(kind,data)).font,ctx=document.createElement('canvas').getContext('2d');
      const sample='WüriMm0123456789',hasFont=['monospace','serif'].some(base=>{
        ctx.font='26px '+base;const w=ctx.measureText(sample).width;
        ctx.font='26px "'+font+'", '+base;return ctx.measureText(sample).width!==w;
      });
      if(!hasFont)throw Error('A fonte '+font+' está indisponível neste dispositivo. Instala-a ou seleciona outra fonte disponível nas definições salariais.');
    }
    if(kind==='Lohnausweis'||action==='pdf'){
      const bytes=kind==='Lohnausweis'?await payrollCertificate(data):await payrollReportBytes(payrollDocModel(kind,data));
      const blob=new Blob([bytes],{type:'application/pdf'});
      if(action==='pdf'){saveFile(filename,blob);return}
      const url=URL.createObjectURL(blob);
      if(action==='print'){
        win.document.title='Lohnausweis';
        const print=win.document.createElement('button');print.textContent='Imprimir';win.document.body.append(print);
        const frame=win.document.createElement('iframe');frame.style='width:100%;height:90vh;border:0';frame.title='Lohnausweis';
        print.onclick=()=>{frame.contentWindow.focus();frame.contentWindow.print()};
        frame.onload=()=>{try{print.onclick()}catch{}};
        win.document.body.append(frame);frame.src=url;
      }else win.location.replace(url);
      setTimeout(()=>URL.revokeObjectURL(url),600000);return;
    }
    win.document.open();win.document.write(payrollDocumentHTML(kind,data));win.document.close();
    if(action==='preview'){
      const bar=win.document.createElement('nav');bar.className='document-controls';bar.lang='pt-PT';
      const print=win.document.createElement('button');print.type='button';print.textContent='Imprimir';print.onclick=()=>win.print();
      const pdf=win.document.createElement('button');pdf.type='button';pdf.textContent='PDF';pdf.onclick=async()=>{try{await payrollDocument(kind,data,'pdf')}catch(e){win.alert(e.message)}};
      bar.append(pdf,print);win.document.body.prepend(bar);
    }
    if(action==='print'){await Promise.all([...win.document.images].map(i=>i.decode().catch(()=>{})));await win.document.fonts.ready;win.focus();win.print()}
  }catch(err){win?.close();throw err}
}
