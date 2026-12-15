// Abre o anúncio no portal com um navegador da Cloudflare e devolve a página impressa em PDF,
// tal como o portal a imprime (sem nada escrito pelo programa).
import puppeteer from '@cloudflare/puppeteer';
const allowed=/^https:\/\/([a-z0-9-]+\.)*(job-room\.ch|jobs\.ch|jobup\.ch|indeed\.com|linkedin\.com|jobscout24\.ch|jobwinner\.ch|monster\.ch|stepstone\.ch)\//i;
export default {async fetch(req,env){
 if(req.method!=='POST')return new Response('',{status:405});
 const {url}=await req.json().catch(()=>({}));
 if(!allowed.test(String(url||'')))return Response.json({error:'link não permitido'},{status:400});
 let browser;
 try{
  browser=await puppeteer.launch(env.BROWSER);
  const page=await browser.newPage();
  await page.setViewport({width:1100,height:1400});
  await page.setExtraHTTPHeaders({'Accept-Language':'de-CH,de;q=0.9'});
  await page.goto(url,{waitUntil:'networkidle0',timeout:45000});
  // Job-Room: página em alemão e cookies aceites.
  if(/job-room\.ch/i.test(url)){
   await page.evaluate(()=>{const de=[...document.querySelectorAll('a,button')].find(x=>x.textContent.trim()==='DE');de&&de.click()});
   await new Promise(r=>setTimeout(r,2500));
  }
  await page.evaluate(()=>{for(const b of document.querySelectorAll('button')){if(/^(alle akzeptieren|akzeptieren|accept all|accept|einverstanden|ok)$/i.test(b.textContent.trim())){b.click()}}});
  await new Promise(r=>setTimeout(r,800));
  const text=await page.evaluate(()=>document.body.innerText.length);
  if(text<300)return Response.json({error:'página vazia'},{status:502});
  // Imagem do anúncio tal como aparece no ecrã (pedido do Carlos: a imagem do Inserat original),
  // posta em folhas A4 sem mais nada escrito.
  const shot=await page.screenshot({fullPage:true,type:'jpeg',quality:85,encoding:'base64'});
  await page.setContent('<!doctype html><style>@page{size:A4;margin:8mm}html,body{margin:0}img{width:100%;display:block}</style><img src="data:image/jpeg;base64,'+shot+'">',{waitUntil:'load'});
  const pdf=await page.pdf({format:'A4',printBackground:true});
  return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});
 }catch(e){return Response.json({error:String(e?.message||e).slice(0,200)},{status:502})}
 finally{try{await browser?.close()}catch{}}
}};
