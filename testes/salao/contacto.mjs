// Botões Ligar e WhatsApp por baixo do logótipo (09.12.2026), página pública da Marisa.
// Corre: SHOTS=<pasta> node testes/salao/contacto.mjs
import fs from 'node:fs';import {spawn,execSync} from 'node:child_process';
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const PORT=8877,B='http://127.0.0.1:'+PORT,TOK='/tmp/contacto-tokens.json',SH=process.env.SHOTS||'/tmp/contacto';fs.mkdirSync(SH,{recursive:true});
const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const pub=Buffer.from(await crypto.subtle.exportKey('raw',kp.publicKey)).toString('base64');
const srv=spawn('node',[new URL('servidor.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(PORT),SEED:'1',PONTE_PUBLIC_KEY:pub,TOKENS:TOK},stdio:['ignore','pipe','inherit']});
await new Promise(r=>srv.stdout.on('data',d=>String(d).includes('pronto')&&r()));
const sign=async(method,host,path)=>{const ts=String(Date.now());return {'X-Ponte-Ts':ts,'X-Salao-Host':host,'X-Ponte-Sig':Buffer.from(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode([ts,method,host,path].join('\n')))).toString('base64')}};
const {chromium,devices}=await import(execSync('npm root -g').toString().trim()+'/playwright/index.mjs');
const br=await chromium.launch();
try{
 for(const [nome,host] of [['marisa','marisa.taskio.ch'],['flavia','flaviapereira.taskio.ch']]){
  for(const tema of ['escuro','claro']){
   const c=await br.newContext({...devices['iPhone 15 Pro Max'],viewport:{width:440,height:956},deviceScaleFactor:2,colorScheme:tema==='claro'?'light':'dark',locale:'pt-PT'});
   await c.route('https://'+host+'/**',async rt=>{const q=rt.request(),u=new URL(q.url()),path=u.pathname+u.search,m=q.method();
    const res=await fetch(B+path,{method:m,redirect:'manual',body:m==='GET'?undefined:q.postDataBuffer(),headers:{...q.headers(),...await sign(m,host,path)}});
    await rt.fulfill({status:res.status,headers:Object.fromEntries([...res.headers].filter(([k])=>k!=='set-cookie')),body:Buffer.from(await res.arrayBuffer())})});
   const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
   await p.goto('https://'+host+'/salao');await p.evaluate(t=>{try{localStorage.setItem('tema',t);localStorage.setItem('mtema',t);localStorage.setItem('instnao','1')}catch(e){}},tema);await p.reload();await p.waitForTimeout(5500);
   const n=await p.locator('.hct a:visible').count();
   if(nome==='marisa'){
    ok(n===2,nome+' '+tema+': dois botões por baixo do logótipo');
    ok(await p.getAttribute('.hct a[href^="tel:"]','href')==='tel:+41765702303'&&await p.getAttribute('.hct a.w','href')==='https://wa.me/41765702303',nome+': números certos');
    const lb=await p.locator('header>svg').boundingBox(),bb=await p.locator('.hct').boundingBox();ok(bb.y>lb.y+lb.height-2,nome+': botões debaixo do logótipo');
    const al=await p.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:Math.round(b.x),w:Math.round(b.width),h:Math.round(b.height),r:c.borderRadius,f:c.fontSize+' '+c.fontWeight}};return {h:[...document.querySelectorAll('.hct a')].map(r),t:[...document.querySelectorAll('.tabs [data-v]')].filter(e=>e.offsetParent).map(r)}});
    console.log('    medidas',JSON.stringify(al));
    ok(al.h.length===2&&al.t.length===2&&al.h.every((h,i)=>Math.abs(h.x-al.t[i].x)<=1&&Math.abs(h.w-al.t[i].w)<=1&&Math.abs(h.h-al.t[i].h)<=1&&h.r===al.t[i].r&&h.f===al.t[i].f),nome+' '+tema+': Ligar/WhatsApp alinhados e iguais a Início/Marcar');
    await p.screenshot({path:SH+'/'+nome+'-'+tema+'.png'});
    if(tema==='escuro'){await p.click('text=DE').catch(()=>{});await p.waitForTimeout(500);ok(await p.textContent('.hct a[href^="tel:"]')==='Anrufen'||(await p.textContent('.hct a[href^="tel:"]')).includes('Anrufen'),nome+': em alemão «Anrufen»');await p.screenshot({path:SH+'/'+nome+'-de.png'})}
   }else ok(n===0,nome+' '+tema+': sem mudança na Flávia');
   ok(!errs.length,nome+' '+tema+': sem erros '+errs.join(' | '));await c.close()}
 }
}finally{await br.close();srv.kill()}
