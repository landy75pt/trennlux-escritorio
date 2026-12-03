const exAsset='/escritorio/express/assets/';
const exMoneyPattern=/(?<![\d.,])[-+−(]?(?:\d{1,3}(?:['’\u00a0\u202f ]\d{3})+|\d+)[.,]\d{2}(?:[-+)]|\b)(?![.,]\d)/g;
function exParseMoney(raw){
 const t=String(raw??'').trim().replace(/[’'\s]/g,'').replace('−','-');
 if(!t||!/^[-+(]?\d+(?:[.,]\d{1,2})?[+)-]?$/.test(t))return null;
 const n=Math.round(Number(t.replace(/[()+-]/g,'').replace(',','.'))*100);
 return exAmount(n)?(/[(-]/.test(t)?-n:n):null;
}
function exReadDate(raw,year){
 if(!raw)return '';
 if(/^\d{4}-/.test(raw))return exValidDate(raw)?raw:'';
 const [d,m,y]=raw.replace(/\.$/,'').split(/[./-]/);
 const date=(y?(y.length===2?String(year).slice(0,2)+y:y):year)+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
 return exValidDate(date)?date:'';
}
function exLayout(items){
 const ordered=[...items].sort((a,b)=>a.y-b.y||a.x-b.x),lines=[];
 for(const item of ordered){
  if(!item.t.trim())continue;
  let line=lines.at(-1);
  if(!line||Math.abs(line.y-item.y)>Math.max(2,Math.min(item.h,line.h)*.48)){line={y:item.y,h:item.h,items:[]};lines.push(line)}
  line.items.push(item);
 }
 return lines.map(line=>{
  const words=[];let text='';
  for(const item of line.items.sort((a,b)=>a.x-b.x)){
   for(const m of item.t.matchAll(/\S+/g)){
    if(text)text+=' ';const start=text.length;text+=m[0];
    words.push({start,end:text.length,left:item.x+item.w*m.index/item.t.length,right:item.x+item.w*(m.index+m[0].length)/item.t.length});
   }
  }return {text,words};
 });
}
function exColumnHeader(t){
 const terms={out:/\b(belastung(?:en)?|lastschrift(?:en)?|debit(?:s)?|saidas?|debitos?|withdrawals?|addebiti)\b/,in:/\b(gutschrift(?:en)?|credit(?:s)?|credito|entradas?|creditos?|deposits?|accrediti)\b/,balance:/\b(saldo|saldi|balance|solde)\b/};
 const n=exNorm(t);for(const [k,re] of Object.entries(terms))if(re.test(n))return k;
}
function exReadPage(lines,year,{ocr=false,confidence=100,currency}={}){
 let cols={},opening=null,closing=null,current=null;
 const rows=[],flags=new Set(),sample=lines.map(l=>l.text).join('\n');
 const currencies=[...sample.matchAll(/\b(CHF|EUR|USD|GBP)\b/g)].map(m=>m[1]);
 if(currency&&currencies.some(c=>c!==currency))flags.add('Confere os valores na moeda do projeto ('+currency+').');
 const flush=()=>{
  if(!current)return;
  const r=current;current=null;
  if(!r.description.trim())r.review='Confirmar a descrição.';
  if(!r.cents)r.review='Confirmar o montante no original.';
  if(ocr&&confidence<82)r.review='Conferir a leitura do scanner.';
  if(r.date&&!r.date.startsWith(String(year)))r.review='A data pertence a outro exercício.';
  const reference=r.description.match(/\b(?:ref(?:er[eê]ncia|erence|erenz)?\.?|mitteilung|transaktions[- ]?nr)\s*[:#.\-]?\s*([A-Z0-9][A-Z0-9./-]{2,})/i);
  r.reference=reference?.[1]||'';rows.push(r);
 };
 for(const line of lines){
  const {text,words}=line,normal=exNorm(text);
  if(!normal)continue;
  if(/^fortsetzung siehe nachstes blatt/.test(normal)){flush();continue}
  const head={};
  for(const w of words){const key=exColumnHeader(text.slice(w.start,w.end));if(key)head[key]=(w.left+w.right)/2}
  if(head.in!=null&&head.out!=null){flush();cols=head;continue}
  const cardDetail=current&&!current.cents&&/\bdebitkarte\b/i.test(current.description)&&/^\d{1,2}\.\d{1,2}\.\d{2,4}\s+\d{1,2}:\d{2}\b/.test(text);
  const atStart=!cardDetail&&text.match(/^(?:\s*(?:\d+\s+)?)(\d{4}-\d\d-\d\d|\d{1,2}[./-]\d{1,2}(?:[./-](?:\d{4}|\d{2}))?)(?=\.?\s|\.?$)/);
  let masked=text;
  // Mask dates with a year, and the leading booking date. Plain decimal amounts
  // can look like short dates, so never remove a short date in an amount column.
  for(const m of text.matchAll(/\b(?:\d{4}-\d\d-\d\d|\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2}))\b/g))masked=masked.slice(0,m.index)+' '.repeat(m[0].length)+masked.slice(m.index+m[0].length);
  if(atStart)masked=' '.repeat(atStart[0].length)+masked.slice(atStart[0].length);
  const amounts=[...masked.matchAll(exMoneyPattern)].map(m=>{
   const w=words.findLast(w=>w.start<m.index+m[0].length&&w.end>m.index);
   const middle=w?(w.right+w.left)/2:0,sorted=Object.entries(cols).sort((a,b)=>Math.abs(middle-a[1])-Math.abs(middle-b[1]));
   const spacing=sorted.length>1?Math.abs(sorted[0][1]-sorted[1][1]):0;
   const col=sorted.length&&Math.abs(middle-sorted[0][1])<spacing*.48?sorted[0][0]:'';
   return {raw:m[0],value:exParseMoney(m[0]),col,start:m.index,end:m.index+m[0].length};
  });
  const isOpen=/\b(anfangssaldo|eroffnungssaldo|saldovortrag|solde initial|opening balance|balance brought forward|saldo (?:inicial|anterior|vortrag)|alter saldo)\b/.test(normal);
  const isClose=/\b(schlusssaldo|endsaldo|neuer saldo|solde final|closing balance|saldo final|saldo neu)\b/.test(normal);
  if(isOpen||isClose){flush();if(amounts.length){if(isOpen)opening=amounts.at(-1).value;else closing=amounts.at(-1).value}continue}
  if(/^(?:total\b|subtotal\b|ubertrag\b|zwischensaldo\b|saldo (?:per|am|au|em|a)\b|solde (?:au|a)\b|balance (?:as of|on)\b|seite\b|page\b|pagina\b)/.test(normal)){flush();continue}
  if(!atStart&&!current){if(amounts.length)flags.add('Há valores fora das linhas de movimento reconhecidas.');continue}
  if(atStart){flush();current={date:exReadDate(atStart[1],year),description:'',direction:'',cents:null,review:'',reference:''}}
  // Continued lines carrying an additional amount must be checked explicitly.
  if(!atStart&&current.cents!=null&&amounts.length){flags.add('Linha adicional com montante. Confere o original.');continue}
  let desc=masked;
  for(const a of [...amounts].reverse())desc=desc.slice(0,a.start)+' '.repeat(a.end-a.start)+desc.slice(a.end);
  desc=desc.replace(/\b(?:CHF|EUR|USD|GBP)\b/g,' ').replace(/\s+/g,' ').trim();
  if(desc&&current.description.length<800)current.description=[current.description,desc].filter(Boolean).join(' ');
  if(!amounts.length)continue;
  const money=amounts.filter(x=>x.col==='in'||x.col==='out').filter(x=>x.value!==0);
  const a=money.length===1?money[0]:amounts.find(x=>x.col!=='balance')||amounts[0];
  current.cents=a.value==null?null:Math.abs(a.value);
  const signed=/[-−(]/.test(a.raw)?'out':/\+/.test(a.raw)?'in':'';
  const label=exColumnHeader(desc);
  current.direction=['in','out'].includes(a.col)?a.col:signed||(['in','out'].includes(label)?label:'');
  if(money.length>1||amounts.length>1&&!money.length||a.col==='balance'||signed&&current.direction!==signed){
   current.review='Conferir as colunas de valor e saldo.';
  }else if(!current.direction)current.review='Conferir se é entrada ou saída.';
 }
 flush();
 if(!rows.length)flags.add('Página sem movimentos reconhecidos. Confere o original.');
 if(ocr&&confidence<70)flags.add('A qualidade da digitalização é baixa.');
 return {rows,opening,closing,issue:[...flags].join(' '),sample:sample.slice(0,12000),ocr};
}
let exPdfLib,exOcrLib;
async function exLoadScript(url){
 await new Promise((ok,fail)=>{const tag=document.createElement('script');tag.src=url;tag.onload=ok;tag.onerror=()=>{tag.remove();fail(Error('Não foi possível carregar o leitor.'))};document.head.append(tag)});
}
async function exOcrWorker(){
 if(!exOcrLib){await exLoadScript(exAsset+'tesseract.min.js');exOcrLib=window.Tesseract}
 const base=new URL(exAsset,location.origin).href;
 return exOcrLib.createWorker('eng',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',langPath:base,gzip:false});
}
async function exOcrPage(image,year,getWorker,currency){
 const worker=await getWorker();
 await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
 const {data}=await worker.recognize(image,{}, {blocks:true,text:true});
 const words=[];
 for(const b of data.blocks||[])for(const p of b.paragraphs||[])for(const line of p.lines||[])for(const w of line.words||[]){
  const box=w.bbox;words.push({t:w.text,x:box.x0,y:(box.y0+box.y1)/2,w:box.x1-box.x0,h:box.y1-box.y0});
 }
 return exReadPage(exLayout(words),year,{ocr:true,confidence:data.confidence||0,currency});
}
async function exOpenStatement(blob,name){
 if(!/\.pdf$/i.test(name))return {count:1,read:async(i,year,getWorker,currency)=>exOcrPage(blob,year,getWorker,currency),close(){}};
 exPdfLib??=await import(exAsset+'pdf.min.mjs');
 exPdfLib.GlobalWorkerOptions.workerSrc=exAsset+'pdf.worker.min.mjs';
 const pdf=await exPdfLib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),wasmUrl:exAsset,isEvalSupported:false,useSystemFonts:true}).promise;
 return {count:pdf.numPages,close:()=>pdf.destroy(),async read(i,year,getWorker,currency){
  const page=await pdf.getPage(i);
  try{
   const {items}=await page.getTextContent(),lines=exLayout(items.filter(x=>x.str).map(x=>({t:x.str,x:x.transform[4],y:-x.transform[5],w:x.width,h:x.height||10})));
   const native=exReadPage(lines,year,{currency});
   if(native.rows.some(r=>r.date&&r.cents)&&native.sample.trim().length>35)return native;
   const base=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(2.6,2700/Math.max(base.width,base.height))});
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
   try{
    await page.render({canvas,canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport:view}).promise;
    const scanned=await exOcrPage(canvas,year,getWorker,currency);
    if(!scanned.rows.length&&native.sample.length>scanned.sample.length)return native;
    return scanned;
   }finally{canvas.width=canvas.height=1}
  }finally{page.cleanup()}
 }};
}
