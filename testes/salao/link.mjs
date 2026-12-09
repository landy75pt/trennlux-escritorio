// Pré-visualização do link da Flávia e da Marisa (09.12.2026): og:title/og:image na página pública e a imagem acessível sem entrar.
import {spawn} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8887,B='http://127.0.0.1:'+PORT;
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:'/tmp/link-t.json'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(m,H,path)=>{const ts=String(Date.now());return {'User-Agent':'WhatsApp/2.23','X-Ponte-Ts':ts,'X-Salao-Host':H,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,m,H,path].join('\n')))).toString('base64')}};
const get=async(H,path)=>fetch(B+path,{redirect:'manual',headers:await sign('GET',H,path)});
try{
 const F='flaviapereira.taskio.ch';
 for(const path of ['/salao','/salao/marcar']){const r=await get(F,path),t=await r.text();
  ok(r.status===200&&t.includes('og:title" content="Flávia Pereira Aesthetics"')&&/og:image" content="https:\/\/flaviapereira\.taskio\.ch\/salao\/og\.jpg\?v=/.test(t)&&t.includes('summary_large_image'),'Flávia '+path+': tem título e imagem para a pré-visualização')}
 const im=await get(F,'/salao/og.jpg');const buf=Buffer.from(await im.arrayBuffer());ok(im.status===200&&im.headers.get('content-type')==='image/jpeg'&&buf[0]===0xff&&buf[1]===0xd8&&buf.length>20000,'imagem og.jpg servida sem entrar ('+buf.length+' bytes)');
 const m=await (await get('marisa.taskio.ch','/salao')).text();ok(m.includes('og:title" content="Kosmetik by Marisa"')&&m.includes('https://marisa.taskio.ch/salao/og.jpg?v='),'Marisa: título e imagem próprios');
 const mi=await get('marisa.taskio.ch','/salao/og.jpg');const mb=Buffer.from(await mi.arrayBuffer());ok(mi.status===200&&mb.length>20000&&!mb.equals(buf),'Marisa: imagem dela, diferente da Flávia');
}finally{srv.kill()}
