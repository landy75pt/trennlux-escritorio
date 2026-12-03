async function receiptBytes(v,p,payments,customer,logo){
 const {PDFDocument,StandardFonts,rgb}=PDFLib;
 const doc=await PDFDocument.create();
 doc.setTitle('Recibo de atendimento n.º '+p.number);
 doc.setAuthor(v.issuer||'TRENNLUX');
 const regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const mark=await doc.embedPng(logo);
 const ink=rgb(.14,.16,.17),muted=rgb(.32,.35,.37),orange=rgb(.72,.29,.07),rule=rgb(.84,.85,.85);
 let page,y;
 function clean(value){
  return [...String(value??'').replace(/\r\n?/g,'\n')].map(c=>{if(c==='\n')return c;try{regular.encodeText(c);return c}catch{return '?'}}).join('');
 }
 function draw(value,x,baseline,size=11,font=regular,color=ink){page.drawText(clean(value),{x,y:baseline,size,font,color})}
 function next(){
  page=doc.addPage([595,842]);
  page.drawImage(mark,{x:46,y:758,width:145,height:145*mark.height/mark.width});
  draw('RECIBO  /  '+p.number,386,774,13,bold);
  draw(date(p.date),386,755,10,regular,muted);
  page.drawLine({start:{x:46,y:735},end:{x:549,y:735},color:orange,thickness:1.4});y=708;
 }
 function room(height){if(y-height<60)next()}
 function paragraph(value,size=11,font=regular,color=ink){
  const lines=[];let row='';
  for(const c of clean(value)){
   if(c==='\n'){lines.push(row);row='';continue}
   if(font.widthOfTextAtSize(row+c,size)>500){
    const cut=row.lastIndexOf(' ');lines.push(cut>0?row.slice(0,cut):row);row=cut>0?row.slice(cut+1):'';
   }
   row+=c;
  }
  lines.push(row);
  for(const line of lines){room(size+5);draw(line,46,y,size,font,color);y-=size+5}
 }
 function caption(value){room(44);paragraph(value,9,bold,orange)}
 function entry(label,value){room(26);draw(label,46,y,11,regular,muted);const text=clean(value);draw(text,549-bold.widthOfTextAtSize(text,11),y,11,bold);y-=23}
 next();
 paragraph(p.advance?'Recibo de adiantamento (Akonto)':'Recibo de atendimento',23,bold);y-=10;
 caption('EMITENTE');paragraph(v.issuer||'TRENNLUX',13,bold);if(v.address)paragraph(v.address);y-=10;
 caption('CLIENTE');paragraph(v.billName||customer?.name||'',13,bold);if(v.billAddress)paragraph(v.billAddress);y-=10;
 caption('ATENDIMENTO');paragraph(v.description||'Atendimento de escritório',12);
 paragraph('Fatura n.º '+v.number+'   |   '+date(v.date)+(v.kind==='fixed'?'   |   Preço fixo':'   |   Duração: '+hms(v.ms)),10,regular,muted);y-=12;
 if(v.envelopes||v.letters){
  entry('Tempo de atendimento',money(v.timeCents));
  if(v.envelopes)entry('Envelopes ('+v.envelopes+' x CHF 3.50)',money(v.envelopes*350));
  if(v.letters)entry('Cartas impressas ('+v.letters+' x CHF 5.00)',money(v.letters*500));
 }
 const throughReceipt=payments.filter(other=>other.visit===v.id&&other.number<=p.number).reduce((total,other)=>total+other.cents,0);
 room(188);
 page.drawRectangle({x:46,y:y-58,width:503,height:68,color:rgb(1,.96,.92)});
 draw('VALOR RECEBIDO',61,y-11,10,bold,orange);draw(money(p.cents),61,y-42,23,bold);
 y-=84;entry('Meio de pagamento',p.method||'—');entry('Valor do atendimento',money(v.cents));
 entry('Total pago até este recibo',money(throughReceipt));entry('Saldo em aberto à data do recibo',money(v.cents-throughReceipt));
 const pages=doc.getPages();
 pages.forEach((sheet,i)=>{page=sheet;page.drawLine({start:{x:46,y:45},end:{x:549,y:45},color:rule,thickness:.6});draw('TRENNLUX   ·   Recibo n.º '+p.number,46,30,9,regular,muted);draw((i+1)+' / '+pages.length,512,30,9,regular,muted)});
 return await doc.save();
}
