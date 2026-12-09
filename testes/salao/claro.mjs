// Flávia abre sempre em claro (09.12.2026, Carlos), mesmo com «escuro» guardado e telemóvel em modo escuro.
// Corre: node testes/salao/claro.mjs
import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8881,B='http://127.0.0.1:'+PORT;
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:'/tmp/claro-t.json'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [host,esp] of [['flaviapereira.taskio.ch','claro'],['marisa.taskio.ch','escuro']]){
  const c=await br.newContext({...devices['iPhone 13'],colorScheme:esp==='claro'?'dark':'light',locale:'pt-PT'});
  await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path)}});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  const p=await c.newPage();const outro=esp==='claro'?'escuro':'claro';
  for(const path of ['/salao','/salao/caixa','/salao/entrar']){
   await p.goto('https://'+host+path);await p.evaluate(o=>{localStorage.setItem('tema',o);localStorage.setItem('instnao','1')},outro);
   await p.reload();await p.waitForTimeout(600);
   const t=await p.evaluate(()=>document.documentElement.dataset.tema||document.documentElement.dataset.mt||'');
   const bg=await p.evaluate(()=>getComputedStyle(document.body).backgroundColor);
   ok(t===esp,host.split('.')[0]+' '+path+': abre em '+esp+' (tema='+t+', fundo '+bg+')');
  }
  await c.close();
 }
}finally{await br.close();srv.kill()}
