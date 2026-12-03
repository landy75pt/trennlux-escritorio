function exportControls(){
 return '<details><summary>PDF por semana ou mês</summary><label>Período<select id="pdfPeriod"><option value="week">Semana</option><option value="month">Mês</option></select></label><label>Data dentro do período<input id="pdfDay" type="date" value="'+today()+'"></label><button data-pdf-period>Preparar PDF do período</button></details>';
}
function pdfRows(apps,period,day){
 return apps.filter(a=>{const date=a.sentDate||a.date;return date&&(period==='month'?date.slice(0,7)===day.slice(0,7):monday(date)===monday(day))}).sort((a,b)=>(a.sentDate||a.date).localeCompare(b.sentDate||b.date));
}
async function archivedBytes(file){
 const r=await fetch('/api/files/'+encodeURIComponent(file.id),{cache:'no-store'});
 if(!r.ok)throw Error('Não foi possível abrir '+file.name);
 return new Uint8Array(await r.arrayBuffer());
}
async function addOriginal(pdf,name,bytes){
 if(/\.pdf$/i.test(name)){
  const src=await PDFLib.PDFDocument.load(bytes);
  for(const page of await pdf.copyPages(src,src.getPageIndices()))pdf.addPage(page);
  return;
 }
 let pic;
 if(/\.png$/i.test(name))pic=await pdf.embedPng(bytes);
 else if(/\.jpe?g$/i.test(name))pic=await pdf.embedJpg(bytes);
 else if(/\.webp$/i.test(name)){
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/webp'}));
  const cn=document.createElement('canvas');cn.width=bitmap.width;cn.height=bitmap.height;cn.getContext('2d').drawImage(bitmap,0,0);bitmap.close();pic=await pdf.embedPng(cn.toDataURL());
 }else throw Error('Formato sem pré-visualização PDF: '+name);
 const page=pdf.addPage(pic.width>pic.height?[842,595]:[595,842]),scale=Math.min(page.getWidth()/pic.width,page.getHeight()/pic.height);
 const width=pic.width*scale,height=pic.height*scale;
 page.drawImage(pic,{x:(page.getWidth()-width)/2,y:(page.getHeight()-height)/2,width,height});
}
async function addTextPages(pdf,title,body){
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
 const ctx=canvas.getContext('2d');let y;
 function reset(){ctx.fillStyle='#fff';ctx.fillRect(0,0,1190,1684);ctx.fillStyle='#151515';ctx.font='bold 34px sans-serif';ctx.fillText(title,70,96,1050);ctx.font='25px sans-serif';y=165}
 async function flush(){const image=await pdf.embedPng(canvas.toDataURL());pdf.addPage([595,842]).drawImage(image,{x:0,y:0,width:595,height:842})}
 async function line(text){if(y>1600){await flush();reset()}ctx.fillText(text,70,y,1050);y+=38}
 reset();
 for(const paragraph of body.split(/\r?\n/)){
  let current='';
  for(const word of paragraph.split(/\s+/)){const next=current?current+' '+word:word;if(current&&ctx.measureText(next).width>1050){await line(current);current=word}else current=next}
  await line(current);
 }
 await flush();
}
function archivedMail(bytes){
 const raw=new TextDecoder().decode(bytes);
 const decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 const subject=raw.match(/^Subject: =\?UTF-8\?B\?([^?]+)\?=/im);
 const body=raw.match(/Content-Type: text\/plain; charset=UTF-8\r?\nContent-Transfer-Encoding: base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)\r?\n--/i);
 if(!body)return null;
 return [subject?decode(subject[1]):'',decode(body[1])].join('\n\n');
}
async function exportApplications(owner,rows,part){
 if(!rows.length)throw Error('Sem candidaturas no período escolhido.');
 const pdf=await PDFLib.PDFDocument.create(),notes=[];
 for(const a of rows){
  if(part!=='ads'){
   const lines=[owner.name,a.company,a.job,a.sentDate?'Enviada em '+displayDate(a.sentDate):'Rascunho de '+displayDate(a.date),a.channel,a.mailFrom&&'De '+a.mailFrom,a.mailTo&&'Para '+a.mailTo];
   if(a.kind==='spontaneous')lines.push('Candidatura espontânea');
   else if(!a.originalVerified)lines.push('Inserat original por confirmar.');
   let proof;
   if(a.proof?.id){proof=await archivedBytes(a.proof);if(/\.eml$/i.test(a.proof.name)){
    const body=archivedMail(proof);if(body)lines.push('\n'+body);else notes.push(a.company+' · consultar o e-mail original na ficha.');
   }}
   await addTextPages(pdf,'Candidatura',lines.filter(Boolean).join('\n'));
   if(proof&&!/\.eml$/i.test(a.proof.name)){
    if(/\.(pdf|png|jpe?g|webp)$/i.test(a.proof.name))await addOriginal(pdf,a.proof.name,proof);
    else notes.push(a.company+' · comprovativo disponível separadamente na ficha.');
   }
  }
  if(part!=='apps'&&a.kind!=='spontaneous'){
   if(a.originalVerified&&a.adFile?.id)await addOriginal(pdf,a.adFile.name,await archivedBytes(a.adFile));
   else notes.push(a.company+' · falta o Inserat original verificado.');
  }
 }
 if(!pdf.getPageCount())throw Error('Sem Inserats originais verificados para esta seleção.');
 return {bytes:await pdf.save(),notes};
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-pdf-one],[data-pdf-period]');if(!button)return;
 const owner=client,one=button.dataset.pdfOne,part=$('pdfPart').value,day=$('pdfDay').value,output=$('pdfOutput');
 if(!one&&!day){output.textContent='Escolhe uma data.';return}
 const period=$('pdfPeriod').value,rows=one?owner.apps.filter(a=>a.id===one):pdfRows(owner.apps,period,day);
 await openPreparedPdf(button,output,()=>exportApplications(owner,rows,part));
});

// Widths in points inside the printed cells of the landscape 716.007 form.
const ravTextFields={0:'Tag-Monat ',1:'Firma Adresse_',2:'Stellenbezeichnung_',14:'Absagegrund_'};
const ravCheckFields={3:'Zuweisung RAV',4:'Vollzeit',5:'Teilzeit (%)',6:'schriftlich',7:'persönlich',8:'Telefonisch',10:'noch offen',11:'Vorstellungsgespräch',12:'Anstellung',13:'Absage'};

function ravPrintRows(apps){
 if(!apps.length)return [];
 const metrics=PDFLib.StandardFontEmbedder.for('Helvetica');
 let canvasContext;
 function width(text){
  try{return metrics.widthOfTextAtSize(text,9)}
  catch{
   canvasContext??=document.createElement('canvas').getContext('2d');
   canvasContext.font='9px Arial, sans-serif';
   return canvasContext.measureText(text).width;
  }
 }
 function wrap(text,maxWidth){
  const lines=[];
  let line='';
  for(const word of String(text||'').trim().split(/ +/).filter(Boolean)){
   const next=line?line+' '+word:word;
   if(width(next)<=maxWidth){line=next;continue}
   if(line)lines.push(line);
   if(width(word)<=maxWidth){line=word;continue}
   line='';
   for(const ch of word){
    if(line&&width(line+ch)>maxWidth){lines.push(line);line=''}
    line+=ch;
   }
  }
  if(line)lines.push(line);
  return lines.map(line=>line.replaceAll('\u00a0',' '));
 }
 const clean=value=>String(value||'').trim().replace(/\s+/g,' ');
 const rows=[];
 for(const a of apps){
  const d=ravFormDetails(a),extent=Number(d.extent);
  const employer=[a.company,d.address||a.city].map(clean).filter(Boolean).join(', ');
  const phone=clean(d.phone).replaceAll(' ','\u00a0');
  const contact=[clean(d.contact||a.mailTo||a.contactEmail),phone].filter(Boolean).join(', ');
  let companyLines=[...wrap(employer,192),...wrap(contact,192)];
  if(companyLines.length>3){
   const compact=wrap([employer,contact].filter(Boolean).join(' · '),192);
   if(compact.length<companyLines.length)companyLines=compact;
  }
  const partTime=extent>0&&extent<100;
  const job=wrap([clean(a.job),partTime?extent+'%':''].filter(Boolean).join(' · '),124);
  const reason=wrap(clean(d.reason),136);
  const checked=[d.allocation==='yes',extent===100,partTime,['E-mail','Portal','Correio'].includes(a.channel),
   a.channel==='Presencial',a.channel==='Telefone',false,...['open','interview','hired','refused'].map(k=>d.result===k)];
  // Exceptionally long entries continue in the next slot. Date and marks appear once.
  for(let i=0;i<Math.max(1,companyLines.length,job.length,reason.length);i+=3){
   rows.push([i?[]:[displayDate(a.sentDate.slice(0,10))],companyLines.slice(i,i+3),job.slice(i,i+3),
    ...checked.map(mark=>mark&&!i?['X']:[]),reason.slice(i,i+3)]);
  }
 }
 return rows;
}

async function ravMonthlyPdf(template,owner,month,apps){
 const rows=ravPrintRows(apps),result=await PDFLib.PDFDocument.create();
 for(let offset=0;offset<Math.max(1,rows.length);offset+=14){
  const doc=await PDFLib.PDFDocument.load(template),form=doc.getForm();
  const font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const field=(name,value)=>{if(value){const f=form.getTextField(name);f.setFontSize(10);f.setText(String(value))}};
  field('Name und Vorname',owner.lastName?[owner.lastName,owner.firstName].filter(Boolean).join(' '):owner.name);
  field('AHVNr',owner.profile?.ahv);
  field('Monat und Jahr',month.split('-').reverse().join('.'));
  const cells=[];
  rows.slice(offset,offset+14).forEach((row,index)=>{
   const n=index+1,page=doc.getPage(index<8?0:1);
   for(const [k,name] of Object.entries(ravTextFields)){
    if(!row[k].length)continue;
    const widget=form.getTextField(name+n).acroField.getWidgets()[0];
    cells.push({page,rect:widget.getRectangle(),lines:row[k]});
   }
   for(const [k,name] of Object.entries(ravCheckFields)){
    if(row[k].length)form.getCheckBox(name+'_'+n).check();
   }
  });
  form.flatten();
  // The template's pages and widgets are rotated 90°. The PDF x-axis runs down the printed page.
  const rotate=PDFLib.degrees(90);
  for(const {page,rect,lines} of cells){
   for(const [i,line] of lines.entries()){
    const x=rect.x+rect.width/2+(i-(lines.length-1)/2)*10+3,y=rect.y+1.5;
    try{font.encodeText(line)}
    catch{
     // The standard PDF font does not cover every name. Keep those glyphs as printed text images.
     const canvas=document.createElement('canvas'),scale=4;
     const width=rect.height-3;
     canvas.width=Math.ceil(width*scale);canvas.height=12*scale;
     const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.font='9px Arial, sans-serif';
     ctx.fillText(line,0,9,width);
     const image=await doc.embedPng(canvas.toDataURL());
     page.drawImage(image,{x:x+3,y,width,height:12,rotate});continue;
    }
    page.drawText(line,{x,y,font,size:9,rotate});
   }
  }
  for(const page of await result.copyPages(doc,doc.getPageIndices()))result.addPage(page);
 }
 return result.save();
}
async function prepareRavPrint(button){
 const owner=client,month=reportMonth,rows=reportRows,output=$('ravPrintOutput');
 return openPreparedPdf(button,output,async()=>{
  const response=await fetch('/escritorio/rav-form.pdf');
  if(!response.ok)throw Error('Não foi possível abrir o formulário RAV.');
  return {bytes:await ravMonthlyPdf(await response.arrayBuffer(),owner,month,rows)};
 });
}
async function openPreparedPdf(button,output,generate){
 if(button.disabled)return;
 button.disabled=true;output.textContent='';
 // Reserve the viewer during the click, before asynchronous PDF generation.
 const viewer=window.open('','_blank');
 if(viewer)viewer.opener=null;
 try{
  const {bytes,notes=[]}=await generate();
  if(viewer?.closed||(!viewer&&!output.isConnected))return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  output.textContent=notes.join(' ');
  if(viewer)viewer.location.replace(url);
  else window.location.assign(url);
  setTimeout(()=>URL.revokeObjectURL(url),600000);
 }catch(e){
  if(viewer&&!viewer.closed)viewer.close();
  output.textContent=e.message;
 }finally{button.disabled=false}
}
