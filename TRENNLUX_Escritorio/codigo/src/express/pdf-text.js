// PDF.js 5.6.205 core is already shipped with the site. This adapter reads the
// original text and coordinates only. Pages requiring rasterisation go to OCR.
async function exPdfTextDocument(bytes){
 const handler={send(){},sendWithPromise(){return Promise.reject(Error('Recurso PDF externo.'))}};
 const manager=new LocalPdfManager({docId:'express-'+crypto.randomUUID(),source:bytes,enableXfa:false,handler,
  evaluatorOptions:{isEvalSupported:false,useSystemFonts:false,useWasm:false,ignoreErrors:false,disableFontFace:true,
   useWorkerFetch:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false}});
 await manager.ensureDoc('checkHeader');await manager.ensureDoc('parseStartXRef');await manager.ensureDoc('parse',[false]);
 return {count:await manager.ensureDoc('numPages'),close:()=>manager.cleanup(),async read(n){
  const page=await manager.getPage(n-1),items=[];
  const task=new WorkerTask('Contabilidade Express');
  try{
   await page.extractTextContent({handler,task,includeMarkedContent:false,disableNormalization:false,
    sink:{desiredSize:Infinity,ready:Promise.resolve(),enqueue(part){
     for(const item of part.items)if(item.str?.trim())items.push({t:item.str,x:item.transform[4],y:-item.transform[5],w:item.width,h:item.height||10});
    }}});
   return items;
  }finally{task.finish()}
 }};
}
