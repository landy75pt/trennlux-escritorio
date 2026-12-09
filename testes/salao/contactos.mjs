// Só «Marcar» no topo e telefone com ícones (09.12.2026, Carlos), Flávia e Marisa.
// Corre: SHOTS=<pasta> node testes/salao/contactos.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8879,B='http://127.0.0.1:'+PORT,SH=process.env.SHOTS||'/tmp/contactos';fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:'/tmp/contactos-t.json'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [host,tema] of [['flaviapereira.taskio.ch','claro'],['flaviapereira.taskio.ch','escuro'],['marisa.taskio.ch','escuro'],['marisa.taskio.ch','claro']]){
  await fetch(B+'/salao',{headers:await sign('GET',host,'/salao')});
  const c=await br.newContext({...devices['iPhone 13'],colorScheme:tema==='claro'?'light':'dark',locale:'pt-PT'});
  await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path)}});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));const tag=host.split('.')[0]+'-'+tema,shot=n=>p.screenshot({path:SH+'/'+tag+'-'+n+'.png'});
  await p.goto('https://'+host+'/salao');await p.evaluate(()=>{localStorage.setItem('instnao','1');localStorage.setItem('tema',document.documentElement.dataset.tema||'')});await p.reload();await p.waitForTimeout(5200);
  if(tema==='escuro'&&await p.evaluate(()=>document.documentElement.dataset.tema!=='escuro')){await p.click('#tema, .tops button[aria-label*=ema], .tops button:nth-child(2)').catch(()=>{});await p.waitForTimeout(400)}
  ok(!(await p.isVisible('nav.tabs [data-v=info]')),tag+': sem o separador «Início»');ok(await p.isVisible('nav.tabs [data-v=marcar]'),tag+': «Marcar» no topo');
  await p.screenshot({path:SH+'/'+tag+'-1-inicio.png',fullPage:true});
  const n=await p.locator('.ctel .ti').count();
  if(host.startsWith('flavia')){ok(n===2,tag+': dois ícones à frente do número');ok(await p.getAttribute('.ctel .ti[href^="tel:"]','aria-label')==='Ligar',tag+': ícone «Ligar»');ok((await p.getAttribute('.ctel .ti[href*="wa.me"]','href')).includes('41798179953'),tag+': ícone WhatsApp');
   const ct=p.locator('.ct');await ct.scrollIntoViewIfNeeded();await p.evaluate(()=>scrollBy(0,-260));await p.waitForTimeout(500);await shot('2-contactos')}
  else ok(n===0,tag+': sem telefone, sem ícones (ainda não há número)');
  await p.evaluate(()=>scrollTo(0,0));await p.click('nav.tabs [data-v=marcar]');await p.waitForTimeout(900);ok(await p.evaluate(()=>document.body.classList.contains('mm')),tag+': «Marcar» abre a marcação');await shot('3-marcar');
  await p.click('header>svg');await p.waitForTimeout(700);ok(await p.evaluate(()=>document.body.classList.contains('mi')),tag+': tocar no logótipo volta ao Início');
  ok(!errs.length,tag+': sem erros ('+errs.join('|')+')');await c.close();
 }
}finally{await br.close();srv.kill()}
