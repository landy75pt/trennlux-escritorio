// O código da apresentação da Flávia (09.12.2026) abre a caixa dela.
import {spawn} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8885,B='http://127.0.0.1:'+PORT,H=process.env.HOST||'flaviapereira.taskio.ch',K=process.env.CODIGO;
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:'/tmp/codigo-t.json'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(m,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':H,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,m,H,path].join('\n')))).toString('base64')}};
try{
 await fetch(B+'/salao',{headers:await sign('GET','/salao')});await new Promise(r=>setTimeout(r,500));
 for(const [k,esp] of [[K,true],['000000',false]]){const path='/salao/entrar?k='+k;const r=await fetch(B+path,{redirect:'manual',headers:await sign('GET',path)});
  const ck=(r.headers.getSetCookie()||[]).some(x=>x.startsWith('salao_k=')&&!x.startsWith('salao_k=;'));ok(ck===esp,'código '+(esp?'certo entra':'errado não entra')+' ('+r.status+')')}
}finally{srv.kill()}
