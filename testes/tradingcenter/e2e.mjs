// Tradingcenter (12.12.2026): o endereço próprio passa tudo ao programa do escritório, sem mudar nada nele.
//   PORT=8894 TOKENS=/tmp/tc-t.json node testes/salao/servidor.mjs &
//   PORT=8894 TOKENS=/tmp/tc-t.json node testes/tradingcenter/e2e.mjs     # SHOTS=pasta guarda capturas
// Aqui o «service binding» é simulado: o Worker tradingcenter corre na porta 8896 e envia cada pedido ao servidor do escritório.
import http from 'node:http';import fs from 'node:fs';import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const tc=(await import(new URL('../../tradingcenter/index.js',import.meta.url).href)).default;
const T=JSON.parse(fs.readFileSync(process.env.TOKENS||'/tmp/salao-tokens.json'));
const ESC='http://localhost:'+(process.env.PORT||8787),TP=8896,B='http://localhost:'+TP,SH=process.env.SHOTS||'/tmp';
const ok=(c,m)=>{if(!c){console.log('FALHOU: '+m);process.exitCode=1}else console.log('ok  '+m)};
const vistos=[];
const env={ESCRITORIO:{fetch:req=>{const u=new URL(req.url);vistos.push(u.pathname);return fetch(ESC+u.pathname+u.search,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:req.body,duplex:'half',redirect:'manual'})}}};
const srv=http.createServer(async(req,res)=>{const ch=[];for await(const c of req)ch.push(c);const h=new Headers();for(const [k,v] of Object.entries(req.headers))h.set(k,[].concat(v).join(', '));
 const out=await tc.fetch(new Request(B+req.url,{method:req.method,headers:h,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(ch)}),env);
 const hh={};out.headers.forEach((v,k)=>{if(k!=='content-encoding'&&k!=='content-length')hh[k]=v});const sc=out.headers.getSetCookie?.();if(sc?.length)hh['set-cookie']=sc;
 res.writeHead(out.status,hh);res.end(Buffer.from(await out.arrayBuffer()))}).listen(TP);
const b=await chromium.launch({args:['--no-proxy-server']});const errs=[];
const cx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2});const p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
// Mesmas respostas pelo endereço Tradingcenter e diretamente no escritório, com e sem sessão.
const st=async(base,path,ck)=>(await fetch(base+path,{redirect:'manual',headers:{Accept:'text/html',...(ck?{Cookie:'CF_Authorization='+ck}:{})}})).status;
for(const path of ['/escritorio','/entrar','/escritorio/manifest.webmanifest','/escritorio/api/clients'])for(const ck of ['',T.carlos,T.outra]){
 const a=await st(ESC,path,ck),t=await st(B,path,ck);ok(a===t,path+' '+(ck===T.carlos?'(Carlos)':ck?'(intruso)':'(sem sessão)')+': igual ao escritório ('+t+')')}
await p.goto(B+'/escritorio');await p.waitForLoadState('networkidle');
await p.screenshot({path:SH+'/tradingcenter-sem-sessao.png'});
// Estado do escritório completo no R2 simulado (o servidor de teste só cria clientes e documentos).
{const I='http://127.0.0.1:'+(Number(process.env.PORT||8787)+1)+'/',k='trennlux/office/state.json',o=await (await fetch(I+encodeURIComponent(k))).json();
 await fetch(I+encodeURIComponent(k),{method:'PUT',body:JSON.stringify({payments:[],visits:[],notes:[],...o})})}
await cx.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'localhost',path:'/'}]);
await p.goto(B+'/escritorio');await p.waitForLoadState('networkidle');
ok(p.url()===B+'/escritorio','com a Access: abre o programa do escritório no endereço Tradingcenter');
await p.screenshot({path:SH+'/tradingcenter-escritorio.png'});
{const m=await p.evaluate(()=>fetch('/escritorio/manifest.webmanifest').then(r=>r.json()));ok(m.name==='Tradingcenter'&&m.short_name==='Tradingcenter'&&m.icons?.length===2&&m.start_url==='/escritorio','app instalada chama-se Tradingcenter, com o mesmo ícone')}
ok(vistos.every(x=>x),'todos os pedidos passaram pelo programa do escritório ('+vistos.length+')');
ok(!errs.length,'sem erros na página'+(errs.length?': '+errs.join(' | '):''));
await b.close();srv.close();
