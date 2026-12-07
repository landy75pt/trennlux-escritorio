// taskio-ponte: entrada pública (sem Cloudflare Access) para as apps de clientes em <nome>.taskio.ch.
// Só aceita pedidos /salao assinados pelo Taskio (Ed25519) e passa-os ao Worker do escritório
// por service binding. O Worker do escritório volta a verificar a assinatura.
const enc=new TextEncoder();
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function ponteOk(req,publicKey){
 const ts=req.headers.get('X-Ponte-Ts')||'',sig=req.headers.get('X-Ponte-Sig')||'',host=(req.headers.get('X-Salao-Host')||'').toLowerCase();
 if(!publicKey||!/^\d{10,13}$/.test(ts)||!sig||!host)return false;
 if(Math.abs(Date.now()-Number(ts))>120000)return false;
 const u=new URL(req.url);
 try{
  const key=await crypto.subtle.importKey('raw',b64(publicKey),{name:'Ed25519'},false,['verify']);
  return await crypto.subtle.verify({name:'Ed25519'},key,b64(sig),enc.encode([ts,req.method,host,u.pathname+u.search].join('\n')));
 }catch{return false}
}
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(u.pathname!=='/salao'&&!u.pathname.startsWith('/salao/'))return new Response('',{status:404});
 if(!await ponteOk(req,String(env.PONTE_PUBLIC_KEY||'')))return new Response('',{status:403});
 return env.ESCRITORIO.fetch(req);
}};
