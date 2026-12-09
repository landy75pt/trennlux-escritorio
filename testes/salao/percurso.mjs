// Percurso completo da app da Flávia num telemóvel limpo (08.12.2026, antes da apresentação do Carlos).
// abertura → página → marcar → avaliações → claro/escuro → roda dentada → código → caixa → recibo, em claro/escuro e PT/DE.
// Corre: SHOTS=<pasta> node testes/salao/percurso.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8817,B='http://127.0.0.1:'+PORT,TOK='/tmp/percurso-tokens.json',FH='flaviapereira.taskio.ch',SH=process.env.SHOTS||'/tmp/percurso';
fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
try{
 await fetch(B+'/salao',{headers:await sign('GET',FH,'/salao')});await fetch(B+'/salao',{headers:await sign('GET','marisa.taskio.ch','/salao')});
 const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json();
 const fid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===FH);
 const rc=await fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify({action:'code',company:fid})});
 const code=(await rc.json()).code;ok(/^[A-Z0-9-]{6,19}$/.test(code||''),'código de teste da Flávia criado');
 const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
 const br=await chromium.launch();
 // Computador (08.12.2026: o Carlos não viu a abertura no computador): normal, separador em segundo plano e ecrã largo.
 for(const dev of ['Desktop Chrome','Desktop Edge']){const c=await br.newContext({...devices[dev]});
  await c.route('https://'+FH+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();const res=await fetch(B+path,{method:m,redirect:'manual',headers:{...q.headers(),...await sign(m,FH,path)}});await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers]),body:Buffer.from(await res.arrayBuffer())})});
  const p=await c.newPage(),tg=dev.replace('Desktop ','pc-').toLowerCase();await p.goto('https://'+FH+'/salao');await p.waitForTimeout(1100);ok(await p.isVisible('#abre.on'),tg+': abertura aparece ao abrir o endereço no computador');await p.screenshot({path:SH+'/'+tg+'-1-abertura.png'});
  await p.waitForTimeout(4000);ok(await p.isHidden('#abre'),tg+': abertura sai sozinha');await p.screenshot({path:SH+'/'+tg+'-2-pagina.png'});
  const q=await c.newPage();await q.addInitScript(()=>{window.__h=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__h})});await q.goto('https://'+FH+'/salao');await q.waitForTimeout(4500);
  await q.evaluate(()=>{window.__h=false;document.dispatchEvent(new Event('visibilitychange'))});await q.waitForTimeout(500);ok(await q.isVisible('#abre.on'),tg+': separador aberto em segundo plano mostra a abertura quando se vê');
  await c.close()}
 for(const tema of ['claro','escuro'])for(const L of ['pt','de']){
  const tag=tema+'-'+L,shot=n=>p.screenshot({path:SH+'/'+tag+'-'+n+'.png'});
  // Telemóvel limpo: sem cookies nem localStorage; a língua vem do iPhone.
  const c=await br.newContext({...devices['iPhone 13'],colorScheme:tema==='claro'?'light':'dark',locale:L==='de'?'de-CH':'pt-PT'});
  const jar=new Map();
  await c.route('https://'+FH+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();
   const ck=[...jar].map(([k,v])=>k+'='+v).join('; ');
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,FH,path),...(ck?{Cookie:ck}:{})}});
   for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
   if(res.status===303&&m==='POST')return rt.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+res.headers.get('location')+'">'});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  const errs=[];const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
  const semCaixaVermelha=async()=>!(await p.evaluate(()=>[...document.querySelectorAll('pre')].some(x=>x.offsetParent&&/versão|abertura/.test(x.textContent))));
  // 1. abertura
  await p.goto('https://'+FH+'/salao');await p.waitForTimeout(900);ok(await p.isVisible('#abre'),tag+': abertura aparece');await shot('01-abertura');
  await p.waitForTimeout(3200);ok(await p.isHidden('#abre'),tag+': abertura sai sozinha');
  // 2. página
  const txt=await p.evaluate(()=>document.body.innerText);
  ok(L==='de'?/Termin|Behandlungen/.test(txt)&&!/Marcar tratamento|Tratamentos de rosto/.test(txt):/Marcar/.test(txt),tag+': página na língua do telemóvel');
  await shot('02-pagina');
  // 3. marcar
  await p.click('.tabs [data-v=marcar]');await p.waitForTimeout(900);
  if(await p.isVisible('.cats .cat >> nth=0')){await p.click('.cats .cat >> nth=0');await p.waitForTimeout(600)}
  await shot('03-tratamentos');
  await p.click('#lista .sv >> nth=0');await p.waitForTimeout(1500);await shot('04-dia');
  // 4. avaliações
  await p.click('.tabs [data-v=info]');await p.waitForTimeout(600);ok(await p.isHidden('#tbar'),tag+': no Início não fica a barra «Total a pagar»');await shot('05a-inicio-depois');await p.locator('a.avtop:visible').first().click();await p.waitForTimeout(1200);ok(await p.evaluate(()=>{const r=document.getElementById('avaliacoes')?.getBoundingClientRect();return !!r&&r.top<600&&r.bottom>0}),tag+': «Ver avaliações» leva às avaliações');await shot('05-avaliacoes');
  // 5. claro/escuro (várias vezes, com toques perto do logótipo): nunca aparece a caixa vermelha
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(300);
  for(let i=0;i<6;i++){await p.click('#tema');await p.waitForTimeout(150);await p.click('header svg',{force:true}).catch(()=>{})}
  await p.waitForTimeout(600);ok(await semCaixaVermelha(),tag+': mudar a cor e tocar no logótipo não mostra caixa de diagnóstico');await shot('06-tema-trocado');
  await p.click('#tema');await p.click('#tema');await p.evaluate(t=>{localStorage.setItem('tema',t);salonTema(t)},tema);await p.waitForTimeout(300);
  // 6. roda dentada → entrada da dona
  await p.click('#dona');await p.waitForURL('**/salao/caixa');await p.waitForTimeout(900);
  const lg=await p.content();
  ok(!/taskio|Taskio/.test(await p.evaluate(()=>document.body.innerText))&&!lg.includes('#0f2e50')&&lg.includes('AESTHETICS'),tag+': entrada com a marca FP, nada de Taskio azul');
  ok(await p.isHidden('#fid'),tag+': telemóvel novo não mostra «Entrar com Face ID»');
  ok(L==='de'?(await p.textContent('h1'))==='Geschützter Bereich':(await p.textContent('h1'))==='Entrada reservada',tag+': entrada na língua certa');
  ok(await p.evaluate(()=>document.documentElement.dataset.tema)===tema,tag+': entrada no mesmo tema da página');
  await shot('07-entrada');
  // código errado
  await p.fill('#k','000000');await p.click('form button');await p.waitForTimeout(1200);
  ok((await p.textContent('#err')).length>5,tag+': código errado dá mensagem');await shot('08-codigo-errado');
  // 7. código certo → caixa
  await p.fill('#k',code);await p.click('form button');await p.waitForURL('**/salao/caixa',{waitUntil:'load'});await p.waitForTimeout(1200);
  await p.waitForTimeout(800);await shot('09-ola');await p.waitForTimeout(3500);
  ok(await p.isVisible('#v-registar'),tag+': código entra na caixa');
  const cx=await p.evaluate(()=>document.body.innerText);ok(!/taskio|Marisa/i.test(cx.replace(/Entrar com Face ID/,'')),tag+': caixa sem Taskio nem Marisa');
  await shot('10-caixa');
  for(const [n,h] of [['11-movimentos','#movimentos'],['12-agenda','#marcacoes'],['13-clientes','#clientes']]){await p.evaluate(x=>location.hash=x,h);await p.waitForTimeout(900);await shot(n)}
  // 8. registar uma entrada e abrir o recibo
  await p.evaluate(()=>location.hash='#registar');await p.waitForTimeout(500);
  if(await p.isVisible('#ok'))await p.click('#ok');
  await p.click('[data-k="in"]');await p.waitForTimeout(300);
  const op=await p.$$eval('#trat option',o=>o.map(x=>x.value).filter(Boolean));if(op.length)await p.selectOption('#trat',op[1]||op[0]);
  await p.fill('#valor','85');await p.click('#save');await p.waitForTimeout(1800);await shot('10b-registado');
  // 8. recibo
  await p.evaluate(()=>location.hash='#movimentos');await p.waitForTimeout(600);
  if(await p.locator('[data-rec]:visible').count()){await p.locator('[data-rec]:visible').first().click();await p.waitForTimeout(1500);ok(await p.isVisible('.sheet canvas'),tag+': recibo abre');await shot('14-recibo');await p.keyboard.press('Escape')}
  else ok(false,tag+': há uma entrada para abrir o recibo');
  // 9. A minha página (★)
  const est=p.locator('#mtema, #minha, [aria-label*="página"]').first();if(await est.count()){await est.click().catch(()=>{});await p.waitForTimeout(900);await shot('15-minha-pagina')}
  ok(!errs.length,tag+': sem erros de JavaScript'+(errs.length?' ('+errs.join(' | ')+')':''));
  await c.close();
 }
 await br.close();
}finally{srv.kill()}
