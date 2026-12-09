// Bolinha do ícone e abertura nos pedidos (09.12.2026), nas apps da Marisa e da Flávia.
// A bolinha mostra quantos pedidos de marcação estão por responder; com pedidos, a caixa abre em Marcações.
// Corre: SHOTS=<pasta> node testes/salao/bolinha.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8867,B='http://127.0.0.1:'+PORT,TOK='/tmp/bolinha-tokens.json',SH=process.env.SHOTS||'/tmp/bolinha',PF='/tmp/bolinha-push.jsonl';fs.mkdirSync(SH,{recursive:true});fs.rmSync(PF,{force:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK,PUSH_SIMULADO:PF},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const T=JSON.parse(fs.readFileSync(TOK));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const office=b=>fetch(B+'/escritorio/salao/api',{method:'POST',headers:{Cookie:'CF_Authorization='+T.carlos,Origin:B,'X-RAV-Write':'1','Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [nome,host] of [['marisa','marisa.taskio.ch'],['flavia','flaviapereira.taskio.ch']].filter(([n])=>!process.env.SO||process.env.SO===n)){
  const req=async(m,path,body)=>fetch(B+path,{method:m,body,headers:{...await sign(m,host,path),Origin:'https://'+host,'Content-Type':'application/json'}});
  await req('GET','/salao');
  const cfg=await (await fetch('http://127.0.0.1:'+(PORT+1)+'/trennlux/salao/config.json')).json(),cid=Object.keys(cfg.salons).find(k=>cfg.salons[k].host===host);
  const code=(await office({action:'code',company:cid})).code;
  const ctx=async(nat)=>{const c=await br.newContext({...devices['iPhone 15 Pro Max'],viewport:{width:440,height:956},deviceScaleFactor:2,colorScheme:'dark',locale:'pt-PT'});
   const jar=new Map();
   await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method(),ck=[...jar].map(([k,v])=>k+'='+v).join('; ');
    const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path),...(ck?{Cookie:ck}:{})}});
    for(const sc of res.headers.getSetCookie()){const [kv]=sc.split(';'),i=kv.indexOf('=');jar.set(kv.slice(0,i),kv.slice(i+1))}
    if(res.status===303&&m==='POST')return rt.fulfill({status:200,contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+res.headers.get('location')+'">'});
    await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
   await c.route('https://wa.me/**',rt=>rt.fulfill({status:200,body:'wa'}));
   await c.addInitScript(nat=>{const log=window.__b=[];try{localStorage.setItem('instnao','1')}catch(e){}
    if(nat){window.Capacitor={isNativePlatform:()=>true,Plugins:{
     SalaoNative:{biometry:async()=>({available:false}),authenticate:async()=>({ok:true}),clearBadge:async()=>{log.push(0)},setBadge:async o=>{log.push(o.n)}},
     PushNotifications:{checkPermissions:async()=>({receive:'granted'}),requestPermissions:async()=>({receive:'granted'}),register:async()=>{},addListener:async()=>({remove(){}})}}}}
    else{navigator.setAppBadge=async n=>{log.push(n)};navigator.clearAppBadge=async()=>{log.push(0)}}},nat);
   return c};
  const entra=async p=>{await p.goto('https://'+host+'/salao/caixa');await p.waitForTimeout(800);await p.fill('#k',code);await p.click('form button');await p.waitForURL('**/salao/caixa*',{waitUntil:'load'});await p.waitForTimeout(5500)};
  // 1) Sem pedidos: abre como sempre, sem bolinha
  for(const nat of [true,false]){const c=await ctx(nat),p=await c.newPage();await entra(p);
   const h=await p.evaluate(()=>location.hash),b=await p.evaluate(()=>window.__b);
   ok((h===''||h==='#registar')&&!b.some(n=>n>0),nome+(nat?' (app)':' (web)')+': sem pedidos abre como sempre e sem bolinha');await c.close()}
  // 2) Duas clientes marcam online
  const api=await (await req('GET','/salao/marcar/api')).json(),sv=api.servicos[0][1][0],dia=api.dias[2];
  for(const [i,nm] of [[0,'Ana Exemplo'],[1,'Bea Exemplo']]){const horas=(await (await req('GET','/salao/marcar/api?dia='+dia+'&servico='+encodeURIComponent(sv[0]))).json()).horas;
   ok((await (await req('POST','/salao/marcar/api',JSON.stringify({servico:sv[0],data:dia,hora:horas[i],nome:nm,tel:'079 123 45 6'+i,lingua:'pt',consent:true}))).json()).ok,nome+': marcação online de '+nm)}
  // 3) Ao abrir: vai às Marcações; bolinha = pedidos por responder; confirmar um baixa a bolinha (app: 2→1; web: 1→0)
  for(const nat of [true,false]){const c=await ctx(nat),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));await entra(p);
   const t=nat?' (app)':' (web)';
   ok(await p.evaluate(()=>location.hash)==='#marcacoes'&&await p.isVisible('#ped'),nome+t+': com pedidos abre logo em Marcações');
   const N=nat?2:1;{const b=await p.evaluate(()=>window.__b);ok(b.at(-1)===N,nome+t+': bolinha '+N+' '+JSON.stringify(b))}
   if(nat){await p.screenshot({path:SH+'/'+nome+'-abre-nos-pedidos.png'})}
   const pop=c.waitForEvent('page',{timeout:4000}).catch(()=>null);await p.locator('#pedl [data-pok]').first().click();const w=await pop;if(w)await w.close();await p.waitForTimeout(1500);
   ok((await p.evaluate(()=>window.__b)).at(-1)===N-1,nome+t+': depois de confirmar um, bolinha '+(N-1));
   if(!nat){
    await p.evaluate(()=>{location.hash=''});await p.reload();await p.waitForTimeout(5000);ok(['','#registar'].includes(await p.evaluate(()=>location.hash)),nome+t+': depois de responder a tudo, volta a abrir como sempre')}
   ok(!errs.length,nome+t+': sem erros na página '+errs.join(' | '));await c.close()}
  // 4) A página das clientes não pede licença nem mexe na bolinha
  {const c=await ctx(false),p=await c.newPage();await p.goto('https://'+host+'/salao');await p.waitForTimeout(5500);await p.click('body').catch(()=>{});
   ok(!(await p.evaluate(()=>window.__b)).length,nome+': página das clientes sem bolinha');await c.close()}
 }
}finally{await br.close();srv.kill()}
