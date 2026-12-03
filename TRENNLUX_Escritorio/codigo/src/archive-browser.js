// Group originals by their own date, never by the date the index was imported.
const archiveMonths='Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ');
function archivePeriod(d){
 const parts=[d.month||'',d.name||'',...(d.relativePath||'').split(/[\\/]/).slice(0,-1).reverse()];
 let year='',month='';
 const names=['jan','feb|fev','mar|mär|maerz','apr|abr','mai|may','jun','jul','aug|ago','sep|set','okt|oct|out','nov','dez|dec'];
 for(const part of parts){
  const iso=part.match(/(?:^|\D)((?:19|20)\d{2})[-_. ](0?[1-9]|1[012])(?:\D|$)/);
  const eu=part.match(/(?:^|\D)(0?[1-9]|1[012])[-_. ]((?:19|20)\d{2})(?:\D|$)/);
  if(!year)year=iso?.[1]||eu?.[2]||part.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/)?.[1]||'';
  if(!month){
   const named=names.findIndex(n=>new RegExp('(?:^|[^a-zä])(?:'+n+')[a-zä]*(?=$|[^a-zä])','i').test(part));
   month=iso?.[2]||eu?.[1]||(named>=0?String(named+1):'')||part.match(/^(0?[1-9]|1[012])$/)?.[1]||'';
  }
  if(year&&month)break;
 }
 return [year||'Sem data',year&&month?archiveMonths[Number(month)-1]:''];
}
function archiveFolder(label,body,count){
 return '<details class="arc-folder"><summary>'+esc(label)+' <small>'+count+'</small></summary>'+body+'</details>';
}
function docs(list){
 if(!list.length)return '<p class="muted">Sem documentos.</p>';
 const years=new Map();
 for(const d of list){
  const [year,month]=archivePeriod(d),folder=month||(year==='Sem data'?(d.relativePath||'').split(/[\\/]/).slice(0,-1).join(' / '):'')||'Outros documentos';
  if(!years.has(year))years.set(year,new Map());
  const groups=years.get(year);if(!groups.has(folder))groups.set(folder,[]);groups.get(folder).push(d);
 }
 const tree=[...years].sort(([a],[b])=>a==='Sem data'?1:b==='Sem data'?-1:b.localeCompare(a)).map(([year,groups])=>{
  const rows=[...groups].sort(([a],[b])=>archiveMonths.indexOf(b)-archiveMonths.indexOf(a)||a.localeCompare(b,'pt')).map(([folder,files])=>{
   const items=files.sort((a,b)=>(a.archiveName||a.name).localeCompare(b.archiveName||b.name,'pt',{numeric:true})).map(d=>'<button type="button" class="arc-file" data-original="'+esc(d.id)+'" '+(d.ravFile?'data-rav-file ':d.attachment?'data-attachment ':'')+'title="'+esc(d.relativePath||d.name)+'"><span>'+esc(d.archiveName||d.name)+'</span></button>').join('');
   return archiveFolder(folder,items,files.length);
  }).join('');
  return archiveFolder(year,rows,[...groups.values()].reduce((n,v)=>n+v.length,0));
 }).join('');
 return '<office-archive><nav class="arc-tree" aria-label="Pastas do arquivo">'+tree+'</nav><div class="arc-pane"><p class="muted">Seleciona um ficheiro para o visualizar.</p></div></office-archive>';
}
async function archiveOfficePreview(blob,ext){
 const files=await readOfficeZip(blob);
 const xml=async key=>new DOMParser().parseFromString(await (await files.get(key)()).text(),'application/xml');
 if(ext==='docx'){
  const doc=await xml('word/document.xml');
  return [...doc.getElementsByTagNameNS('*','p')].map(p=>'<p>'+esc([...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''))+'</p>').join('');
 }

}
async function heicPreview(blob){
 try{
  const image=await createImageBitmap(blob);image.close();
  return blob;
 }catch{
  const {heicTo}=await import('/escritorio/heic-1.6.7.js');
  return heicTo({blob,type:'image/jpeg',quality:.86});
 }
}
let sheetjsLoading;
function sheetjs(){
 if(window.XLSX)return Promise.resolve(window.XLSX);
 if(!sheetjsLoading)sheetjsLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/escritorio/sheetjs.js';
  script.onload=()=>resolve(window.XLSX);script.onerror=()=>{sheetjsLoading=null;reject(Error('Leitor indisponível.'))};document.head.append(script);
 });
 return sheetjsLoading;
}
async function binaryOfficePreview(blob,ext){
 if(blob.size>64*1024*1024)throw Error('Ficheiro demasiado grande.');
 const lib=await sheetjs(),bytes=new Uint8Array(await blob.arrayBuffer());
 if(ext==='xls'||ext==='xlsx'){
  const wb=lib.read(bytes,{type:'array',sheetRows:500,cellHTML:false,bookVBA:false});
  return wb.SheetNames.map((name,i)=>{
   const ws=wb.Sheets[name],range=lib.utils.decode_range(ws['!ref']||'A1');
   range.e.c=Math.min(range.e.c,range.s.c+99);range.e.r=Math.min(range.e.r,range.s.r+499);
   const rows=lib.utils.sheet_to_json(ws,{header:1,raw:false,range,defval:''});
   return '<details '+(i?'':'open')+'><summary>'+esc(name)+'</summary><table>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table></details>';
  }).join('');
 }
 const cfb=lib.CFB.read(bytes,{type:'array'});
 const stream=name=>{const entry=lib.CFB.find(cfb,name);if(!entry)throw Error('Documento inválido.');const data=Uint8Array.from(entry.content);return new DataView(data.buffer)};
 const word=stream('WordDocument'),flags=word.getUint16(10,true);
 if(flags&0x100)throw Error('Documento protegido.');
 const table=stream(flags&0x200?'1Table':'0Table'),bodyLength=word.getUint32(0x4c,true);
 let pos=word.getUint32(0x1a2,true);
 while(table.getUint8(pos)===1)pos+=3+table.getUint16(pos+1,true);
 if(table.getUint8(pos)!==2)throw Error('Documento inválido.');
 const size=table.getUint32(pos+1,true),pieces=(size-4)/12;
 pos+=5;
 if(!Number.isInteger(pieces)||pieces<0||pos+size>table.byteLength)throw Error('Índice inválido.');
 const text=[];
 for(let i=0;i<pieces;i++){
  const from=table.getUint32(pos+4*i,true),to=Math.min(bodyLength,table.getUint32(pos+4*i+4,true));if(from>=bodyLength)break;
  const fc=table.getUint32(pos+4*(pieces+1)+8*i+2,true),compressed=Boolean(fc&0x40000000);
  const start=(fc&0x3fffffff)/(compressed?2:1),length=(to-from)*(compressed?1:2);
  text.push(new TextDecoder(compressed?'windows-1252':'utf-16le').decode(new Uint8Array(word.buffer,start,length)));
 }
 return '<pre>'+esc(text.join('').replace(/\r/g,'\n').replace(/\x07/g,'\t').replace(/[\x00-\x06\x0e-\x1f]/g,''))+'</pre>';
}
if(window.customElements)customElements.define('office-archive',class extends HTMLElement{
 connectedCallback(){this.onclick=e=>{const row=e.target.closest('[data-original]');if(row)this.select(row)}}
 disconnectedCallback(){this.clear()}
 clear(){this.request?.abort();if(this.imageURL)URL.revokeObjectURL(this.imageURL);this.imageURL='';if(this.url)URL.revokeObjectURL(this.url);this.url=''}
 async select(row){
  this.clear();const request=this.request=new AbortController(),pane=this.querySelector('.arc-pane');
  this.querySelector('[aria-current]')?.removeAttribute('aria-current');row.setAttribute('aria-current','true');
  const native=row.hasAttribute('data-attachment'),id=row.dataset.original;
  const ravFile=row.hasAttribute('data-rav-file');
  const d=ravFile?client(current)?.rav?.docs.find(x=>x.id===id):(native?pay.state.attachments:state.documents).find(x=>x.id===id);if(!d)return;
  const actions=native||ravFile?'':btn(d.client?'Alterar cliente':'Identificar cliente','assign',id)+(d.client?btn('Desassociar','unassign',id):'')+(d.client&&d.photoProposal?btn('Rever fotografia','photo',id):'');
  pane.innerHTML='<strong>'+esc(d.archiveName||d.name)+'</strong><div class="arc-tools"></div><div class="arc-content" role="status">A abrir o ficheiro…</div><details class="arc-info"><summary>Detalhes</summary>'+(d.archiveName?'<p>Nome original: '+esc(d.name)+'</p>':'')+esc(d.relativePath||d.month||'')+(d.suggested&&!d.client?'<p>Sugestão: '+esc(client(d.suggested)?.name)+'</p>':'')+(native&&d.caseId?'<p>Baixa: '+esc(pay.state.cases?.[d.caseId]?.start)+'</p>':'')+actions+'</details>';
  const content=pane.querySelector('.arc-content');
  if(matchMedia('(max-width:720px)').matches)pane.scrollIntoView({block:'start'});
  try{
   const url=ravFile?'/api/files/'+encodeURIComponent(id):native?payPath()+'/files/'+encodeURIComponent(id):d.file?'/api/files/'+encodeURIComponent(d.file):d.pcloudZip;
   if(!url)throw Error('Este registo contém apenas a referência ao documento.');
   const remote=!native&&!ravFile&&!d.file;
   if(remote&&new URL(url).origin!=='https://eapi.pcloud.com')throw Error('Origem do documento desconhecida.');
   const privateOriginal=remote?'/escritorio/original/'+encodeURIComponent(id)+'/'+encodeURIComponent(d.name):url;
   let res=await fetch(privateOriginal,{credentials:'same-origin',signal:request.signal});
   let zipFallback=false;
   if(remote&&!res.ok){zipFallback=true;res=await fetch(url,{credentials:remote?'omit':'same-origin',signal:request.signal,referrerPolicy:'no-referrer'})}
   if(!res.ok)throw Error('Não foi possível obter o original.');
   let blob=await res.blob();
   if(zipFallback){
    const files=await readOfficeZip(blob),entry=[...files].find(([name])=>name.split('/').at(-1)===d.name)||([...files].filter(([name])=>!name.endsWith('/')).length===1?[...files].find(([name])=>!name.endsWith('/')):null);
    if(!entry)throw Error('O documento não foi encontrado no arquivo.');blob=await entry[1]();
   }
   if(request.signal.aborted)return;
   const ext=d.name.split('.').at(-1).toLowerCase(),mime={pdf:'application/pdf',png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',avif:'image/avif',ico:'image/x-icon'}[ext];
   const href=this.url=URL.createObjectURL(blob.slice(0,blob.size,mime||'application/octet-stream'));
   const tools=pane.querySelector('.arc-tools'),office=/^(docx?|xlsx?)$/.test(ext);
   const app=office?(ext.startsWith('doc')?'Word':'Excel'):'programa correspondente';
   tools.innerHTML='<button type="button" data-preview>Pré-visualizar</button><button type="button" data-launch>Abrir no '+app+'</button><a download="'+esc(d.archiveName||d.name)+'" href="'+href+'">Descarregar original</a><small role="status"></small>';
   tools.querySelector('[data-launch]').onclick=()=>{
    const hint=tools.querySelector('small');
    if(office&&!zipFallback){
     hint.textContent='Se o '+app+' não abrir o ficheiro privado, descarrega o original e abre-o nas transferências.';
     const link=document.createElement('a');link.href=(app==='Word'?'ms-word':'ms-excel')+':ofv|u|'+new URL(privateOriginal,location.origin).href;link.click();
    }else{
     tools.querySelector('a[download]').click();hint.textContent='Abre o ficheiro descarregado no programa associado.';
    }
   };
   const preview=async()=>{
    try{
     if(ext==='pdf')content.innerHTML='<iframe title="Pré-visualização PDF" src="'+href+'"></iframe>';
     else if(mime)content.innerHTML='<img alt="'+esc(d.archiveName||d.name)+'" src="'+href+'">';
     else if(ext==='heic'||ext==='heif'){
      const png=await heicPreview(blob);if(request.signal.aborted)return;
      if(this.imageURL)URL.revokeObjectURL(this.imageURL);
      this.imageURL=URL.createObjectURL(png);content.innerHTML='<img alt="'+esc(d.archiveName||d.name)+'" src="'+this.imageURL+'">';
     }else if(office){
      const html=ext==='docx'?await archiveOfficePreview(blob,ext):await binaryOfficePreview(blob,ext);
      if(!request.signal.aborted)content.innerHTML=html||'<p>O documento não contém texto ou células visíveis.</p>';
     }else if(['txt','csv','log'].includes(ext)){const pre=document.createElement('pre');pre.textContent=await blob.text();content.replaceChildren(pre)}
     else content.textContent='Este formato está disponível para descarga.';
    }catch{content.textContent='Não foi possível ler a pré-visualização. Abre o original no programa correspondente.'}
   };
   tools.querySelector('[data-preview]').onclick=preview;await preview();
  }catch(err){if(!request.signal.aborted)content.textContent=err.message==='Failed to fetch'?'Não foi possível carregar o original. Seleciona o ficheiro para tentar novamente.':err.message}
 }
});
