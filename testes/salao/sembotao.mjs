// Marisa igual à Flávia (09.12.2026): «Início | Marcar» no topo, sem o botão grande; a pílula «Marcar» aparece ao descer.
// Corre: SHOTS=<pasta> node testes/salao/sembotao.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8877,B='http://127.0.0.1:'+PORT,SH=process.env.SHOTS||'/tmp/sembotao';fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:'/tmp/sembotao-t.json'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [host,tema] of [['marisa.taskio.ch','escuro'],['marisa.taskio.ch','claro'],['flaviapereira.taskio.ch','claro']]){
  await fetch(B+'/salao',{headers:await sign('GET',host,'/salao')});
  const c=await br.newContext({...devices['iPhone 13'],colorScheme:tema==='claro'?'light':'dark',locale:'pt-PT'});
  await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path)}});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));const tag=host.split('.')[0]+'-'+tema,shot=n=>p.screenshot({path:SH+'/'+tag+'-'+n+'.png'});
  await p.goto('https://'+host+'/salao');await p.evaluate(()=>{localStorage.setItem('instnao','1')});await p.reload();await p.waitForTimeout(5200);
  ok(await p.isVisible('nav.tabs [data-v=marcar]'),tag+': separador «Marcar» no topo');ok(!(await p.isVisible('#info .btn.big')),tag+': sem o botão grande no Início');await shot('1-inicio');
  await p.mouse.wheel(0,700);await p.waitForTimeout(900);ok(await p.evaluate(()=>{const m=document.querySelector('.mbar');return !!m&&m.classList.contains('vis')}),tag+': pílula «Marcar» aparece ao descer');await shot('2-descer');
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(400);ok(await p.evaluate(()=>!document.querySelector('.mbar')?.classList.contains('vis')),tag+': no topo a pílula esconde-se');
  await p.click('nav.tabs [data-v=marcar]');await p.waitForTimeout(900);ok(await p.locator('.cats .cat:visible, #lista .sv:visible').count()>0,tag+': «Marcar» abre a marcação');await shot('3-marcar');
  ok(!errs.length,tag+': sem erros ('+errs.join('|')+')');await c.close();
 }
}finally{await br.close();srv.kill()}
