// Avisos da Flávia no telemóvel (09.12.2026, pedido do Carlos): só a dona, bolinha com o número de pedidos por responder,
// e a app abre nas marcações quando há pedidos novos. As clientes nunca veem pedido de avisos nem bolinha.
// Corre: SHOTS=<pasta> node testes/salao/avisos-flavia.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8867,B='http://127.0.0.1:'+PORT,TOK='/tmp/avf-tokens.json',FH='flaviapereira.taskio.ch',SH=process.env.SHOTS||'/tmp/avisos-flavia';
fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(m,h,p)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':h,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,m,h,p].join('\n')))).toString('base64')}};
const api=async(m,path,body)=>fetch(B+path,{method:m,redirect:'manual',body,headers:{...await sign(m,FH,path),Origin:'https://'+FH,...(body?{'Content-Type':'application/json'}:{})}});
let nB=0;const marca=async nome=>{const j=await (await api('GET','/salao/marcar/api')).json(),sv=j.servicos[0][1][0][0],dia=j.dias[2+nB++];
 const h=(await (await api('GET','/salao/marcar/api?dia='+dia+'&servico='+encodeURIComponent(sv))).json()).horas;
 return (await (await api('POST','/salao/marcar/api',JSON.stringify({servico:sv,data:dia,hora:h[0],nome,tel:'079 123 45 6'+nB,lingua:'pt',consent:true}))).json()).ok};
try{
 await api('GET','/salao');
 const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json(),cid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===FH);
 const code=(await (await fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify({action:'code',company:cid})})).json()).code;
 const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
 const br=await chromium.launch();
 const ctx=async()=>{const c=await br.newContext({...devices['iPhone 13'],colorScheme:'light',locale:'pt-PT'});const jar=new Map();
  // Regista o que a página faz com a bolinha e com o pedido de avisos (o Chromium de teste não tem estas funções do iPhone).
  await c.addInitScript(()=>{window.__b=[];window.__perm=0;sessionStorage.setItem('abertura','sem');
   navigator.setAppBadge=n=>{window.__b.push(n);return Promise.resolve()};navigator.clearAppBadge=()=>{window.__b.push(0);return Promise.resolve()};
   if(window.Notification){Object.defineProperty(Notification,'permission',{configurable:true,get:()=>'default'});Notification.requestPermission=()=>{window.__perm++;return Promise.resolve('default')}}window.open=()=>null});
  await c.route('https://'+FH+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();const ck=[...jar].map(([k,v])=>k+'='+v).join('; ');
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,FH,path),...(ck?{Cookie:ck}:{})}});
   for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
   if(res.status===303&&m==='POST')return rt.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+res.headers.get('location')+'">'});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  return c};
 // 1. Cliente: telemóvel limpo, marca um tratamento. Nada de avisos nem bolinha.
 const cc=await ctx(),pc=await cc.newPage();await pc.goto('https://'+FH+'/salao');await pc.waitForTimeout(1500);await pc.click('body');await pc.waitForTimeout(500);
 ok(await marca('Ana Cliente'),'cliente fez uma marcação online');
 await pc.reload();await pc.waitForTimeout(2000);await pc.click('body');await pc.waitForTimeout(500);
 const cli=await pc.evaluate(async()=>({sw:(await navigator.serviceWorker.getRegistrations()).length,b:window.__b,perm:window.__perm,url:location.pathname,dona:localStorage.getItem('dona')}));
 ok(cli.sw===0&&cli.perm===0&&!cli.b.length&&cli.url==='/salao'&&!cli.dona,'cliente: sem pedido de avisos, sem bolinha, fica na página pública');
 ok((await pc.evaluate(async()=>(await fetch('/salao/pendentes')).status))===401,'cliente: não vê quantos pedidos há');
 await cc.close();
 // 2. Dona: toca no aviso → abre /salao/caixa#marcacoes → código → fica nas marcações, com o pedido no topo e a bolinha 1.
 const cd=await ctx(),p=await cd.newPage();
 await p.goto('https://'+FH+'/salao/caixa#marcacoes');await p.waitForTimeout(800);
 ok(await p.evaluate(()=>window.__perm)===0,'dona: a entrada (antes do código) não pede licença de avisos');
 await p.fill('#k',code);await p.click('form button');await p.waitForURL('**/salao/caixa**');await p.waitForTimeout(6000);
 const s1=await p.evaluate(()=>({h:location.hash,ped:!document.getElementById('ped').hidden,n:document.getElementById('pedn').textContent,b:window.__b,dona:localStorage.getItem('dona'),vis:!document.getElementById('v-marcacoes').hidden}));
 ok(s1.h==='#marcacoes'&&s1.vis,'dona: depois do código abre nas marcações');
 ok(s1.ped&&s1.n==='1','dona: «Pedidos novos» no topo com 1 pedido');
 ok(s1.b.at(-1)===1,'dona: bolinha do ícone com 1 ('+JSON.stringify(s1.b)+')');ok(s1.dona==='1','dona: este telemóvel fica marcado como o dela');
 await p.screenshot({path:SH+'/1-marcacoes-1-pedido.png'});
 await p.click('body');await p.waitForTimeout(300);ok(await p.evaluate(()=>window.__perm)===1,'dona: o iPhone pede licença de avisos só depois de ela entrar (no primeiro toque)');
 // 3. Mais um pedido: abrir a app no telemóvel dela vai direto às marcações, com 2.
 ok(await marca('Bea Cliente'),'segunda cliente marcou');
 const p2=await cd.newPage();await p2.goto('https://'+FH+'/salao');await p2.waitForURL('**/salao/caixa#marcacoes',{timeout:8000}).catch(()=>{});await p2.waitForTimeout(4000);
 const s2=await p2.evaluate(()=>({u:location.pathname+location.hash,n:document.getElementById('pedn')?.textContent,b:window.__b}));
 ok(s2.u==='/salao/caixa#marcacoes'&&s2.n==='2'&&s2.b.at(-1)===2,'dona: abrir a app com pedidos vai às marcações e a bolinha mostra 2 ('+JSON.stringify(s2)+')');
 await p2.screenshot({path:SH+'/2-abrir-app-2-pedidos.png'});
 // 4. Confirma um e recusa outro: a bolinha baixa e desaparece.
 await p2.click('[data-pok] >> nth=0');await p2.waitForTimeout(2500);
 ok((await p2.evaluate(()=>window.__b.at(-1)))===1&&(await p2.textContent('#pedn'))==='1','dona: ao confirmar, a bolinha baixa para 1');
 await p2.screenshot({path:SH+'/3-depois-de-confirmar.png'});
 await p2.click('[data-pno] >> nth=0');await p2.waitForTimeout(2500);
 ok((await p2.evaluate(()=>window.__b.at(-1)))===0&&await p2.isHidden('#ped'),'dona: ao recusar o último, a bolinha desaparece');
 // 5. Sem pedidos: abrir a app abre como hoje (página pública).
 const p3=await cd.newPage();await p3.goto('https://'+FH+'/salao');await p3.waitForTimeout(3500);
 ok(await p3.evaluate(()=>location.pathname)==='/salao','dona: sem pedidos, a app abre como hoje');
 await br.close();
}finally{srv.kill()}
