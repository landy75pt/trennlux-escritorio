// Capturas para a App Store (iPhone 6,9": 1320 × 2868) das apps da Marisa e da Flávia, só com dados fictícios,
// e teste da parte nativa (Capacitor simulado): Face ID a cada abertura da caixa, avisos da Apple sem botões.
// Corre: SHOTS=<pasta> node testes/salao/loja.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8847,B='http://127.0.0.1:'+PORT,TOK='/tmp/loja-tokens.json',SH=process.env.SHOTS||'/tmp/loja',PF='/tmp/loja-push.jsonl';fs.mkdirSync(SH,{recursive:true});fs.rmSync(PF,{force:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK,PUSH_SIMULADO:PF,REVISAO:'135790'},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const office=b=>fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [nome,host,tema] of [['marisa','marisa.taskio.ch','escuro'],['flavia','flaviapereira.taskio.ch','claro']]){
  await fetch(B+'/salao',{headers:await sign('GET',host,'/salao')});
  const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json(),cid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===host);
  const code='135790'; // conta da revisão da Apple: caixa de demonstração, nunca a verdadeira
  const ctx=async(nat)=>{const c=await br.newContext({...devices['iPhone 15 Pro Max'],viewport:{width:440,height:956},deviceScaleFactor:3,colorScheme:tema==='claro'?'light':'dark',locale:'pt-PT'});
   const jar=new Map();
   await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method(),ck=[...jar].map(([k,v])=>k+'='+v).join('; ');
    const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path),...(ck?{Cookie:ck}:{})}});
    for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
    if(res.status===303&&m==='POST')return rt.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+res.headers.get('location')+'">'});
    await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
   if(nat)await c.addInitScript(()=>{const log=window.__nat=[];const L={};
    window.Capacitor={isNativePlatform:()=>true,Plugins:{
     SalaoNative:{biometry:async()=>({available:true,kind:'faceId'}),authenticate:async o=>{log.push('faceid:'+o.reason);await new Promise(r=>setTimeout(r,1500));return {ok:true}},clearBadge:async()=>{log.push('badge0')}},
     PushNotifications:{checkPermissions:async()=>({receive:'prompt'}),requestPermissions:async()=>{log.push('pedido');return {receive:'granted'}},register:async()=>{log.push('register');setTimeout(()=>L.registration&&L.registration({value:'cd'.repeat(32)}),50)},addListener:async(e,f)=>{L[e]=f;return {remove(){}}}}}}});
   return c};
  const c=await ctx(false),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  const shot=async n=>{await p.screenshot({path:SH+'/'+nome+'-'+n+'.png'})};
  await p.goto('https://'+host+'/salao');await p.evaluate(t=>{try{localStorage.setItem('tema',t);localStorage.setItem('mtema',t);localStorage.setItem('instnao','1')}catch(e){}},tema);await p.reload();await p.waitForTimeout(5200);
  await shot('1-pagina');
  if(await p.isVisible('#info .btn.big'))await p.click('#info .btn.big');else await p.click('nav.tabs [data-v=marcar]');await p.waitForTimeout(900);if(await p.locator('.cats .cat:visible').count()){await shot('2-grupos');await p.locator('.cats .cat:visible').first().click();await p.waitForTimeout(700)}
  await shot('3-tratamentos');
  await p.locator('#lista .sv:visible').first().click();await p.waitForTimeout(1500);await shot('4-dia-e-hora');
  await p.goto('https://'+host+'/salao/caixa');await p.waitForTimeout(900);await p.fill('#k',code);await p.click('form button');await p.waitForURL('**/salao/caixa',{waitUntil:'load'});await p.waitForTimeout(5200);
  if(await p.isVisible('#ok'))await p.click('#ok');
  if(await p.isVisible('#fidno'))await p.click('#fidno');
  await p.waitForTimeout(400);await shot('5-caixa');
  for(const [n,h] of [['6-agenda','#marcacoes'],['7-movimentos','#movimentos']]){await p.evaluate(x=>location.hash=x,h);await p.waitForTimeout(1000);await shot(n)}
  ok(!errs.length,nome+': sem erros na página ('+errs.join(' | ')+')');
  {const I='http://127.0.0.1:'+(PORT+1)+'/',st=await (await fetch(I+encodeURIComponent('trennlux/salao/revisao-'+host.split('.')[0]+'/state.json'))).text();
   const real=await fetch(I+encodeURIComponent('trennlux/salao/'+cid+'/state.json'));
   ok(/demo/.test(st),nome+': código da revisão abre a caixa de demonstração');ok(!/demom/.test(await real.text()),nome+': caixa verdadeira sem dados de demonstração');
   ok(!JSON.parse(await (await fetch(I+'__keys')).text()).some(k=>k.includes('express/revisao')),nome+': nada vai para a contabilidade')}
  // App nativa simulada: a cookie do código fica, a caixa pede Face ID e liga os avisos sozinha.
  const cn=await ctx(true),q=await cn.newPage(),e2=[];q.on('pageerror',e=>e2.push(e.message));
  await q.goto('https://'+host+'/salao/caixa');await q.fill('#k',code);await q.click('form button');await q.waitForURL('**/salao/caixa',{waitUntil:'load'});
  ok(await q.waitForSelector('#nlock',{state:'visible',timeout:3000}).then(()=>true,()=>false),nome+' (app): caixa tapada até ao Face ID');await q.screenshot({path:SH+'/'+nome+'-app-faceid.png'});
  await q.waitForTimeout(2500);ok(await q.isHidden('#nlock'),nome+' (app): Face ID certo abre a caixa');
  const log=await q.evaluate(()=>window.__nat);ok(log.includes('pedido')&&log.includes('register')&&log.includes('badge0')&&log.some(x=>x.startsWith('faceid')),nome+' (app): pede avisos sem botões, regista o iPhone e apaga a bolinha ('+log.join(',')+')');
  await q.goto('https://'+host+'/salao');await q.waitForTimeout(600);ok(await q.evaluate(()=>document.documentElement.classList.contains('nativo')&&getComputedStyle(document.getElementById('inst')).display==='none'),nome+' (app): página pública sem «Instale a app»');
  ok(!(await q.isVisible('#fidbar')),nome+' (app): sem a barra do Face ID do Safari');
  const subs=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/'+encodeURIComponent('trennlux/salao/avisos/revisao-'+host.split('.')[0]+'.json'))).json();
  ok(subs.subs.some(s=>s.endpoint==='apns:'+(nome==='marisa'?'ch.taskio.marisa':'ch.taskio.flavia')+':'+'cd'.repeat(32)),nome+' (app): iPhone guardado para os avisos nativos');
  ok(!e2.length,nome+' (app): sem erros ('+e2.join(' | ')+')');
  await c.close();await cn.close();
 }
}finally{await br.close();srv.kill()}
