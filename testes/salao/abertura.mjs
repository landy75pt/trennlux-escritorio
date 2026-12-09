// Abertura da Marisa (pétalas, #ab) e da Flávia (#abre): sempre que a app abre e em cada atualização da página (09.12.2026, pedido do Carlos).
// Corre: SHOTS=<pasta> node testes/salao/abertura.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8857,B='http://127.0.0.1:'+PORT,TOK='/tmp/abertura-tokens.json',SH=process.env.SHOTS||'/tmp/abertura';fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [nome,host,sel,dev] of [['marisa','marisa.taskio.ch','#ab','iPhone 13'],['marisa-pc','marisa.taskio.ch','#ab',null],['flavia-pc','flaviapereira.taskio.ch','#abre',null]]){
  await fetch(B+'/salao',{headers:await sign('GET',host,'/salao')});
  const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json(),cid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===host);
  const code=(await (await fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify({action:'code',company:cid})})).json()).code;
  const c=await br.newContext(dev?{...devices[dev],colorScheme:'dark'}:{viewport:{width:1366,height:850},colorScheme:'dark'});const jar=new Map();
  await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method(),ck=[...jar].map(([k,v])=>k+'='+v).join('; ');
   const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path),...(ck?{Cookie:ck}:{})}});
   for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
   if(res.status===303&&m==='POST')return rt.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+res.headers.get('location')+'">'});
   await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
  const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  const vis=async()=>p.evaluate(s=>{const a=document.querySelector(s);return !!a&&!a.hidden&&getComputedStyle(a).display!=='none'},sel);
  await p.goto('https://'+host+'/salao');await p.waitForTimeout(1500);ok(await vis(),nome+': abre ao abrir a app');await p.screenshot({path:SH+'/'+nome+'-1-abrir.png'});
  await p.waitForTimeout(4500);ok(!(await vis()),nome+': sai sozinha');
  await p.reload();await p.waitForTimeout(1500);ok(await vis(),nome+': abre outra vez ao atualizar a página');
  await p.reload();await p.waitForTimeout(1500);ok(await vis(),nome+': e outra vez (sem limite por sessão)');await p.waitForTimeout(4500);
  if(nome.startsWith('marisa')){
   await p.goto('https://'+host+'/salao/caixa');await p.waitForTimeout(800);await p.fill('#k',code);await p.click('form button');await p.waitForURL('**/salao/caixa',{waitUntil:'load'});await p.waitForTimeout(2500);
   ok(!(await vis()),nome+': entrar na caixa a partir da página não repete a abertura');
   await p.waitForTimeout(4000);await p.reload();await p.waitForTimeout(2600);ok(await vis(),nome+': atualizar a caixa mostra a abertura');await p.screenshot({path:SH+'/'+nome+'-2-caixa-atualizar.png'});
  }
  ok(!errs.length,nome+': sem erros ('+errs.join(' | ')+')');await c.close();
 }
}finally{await br.close();srv.kill()}
