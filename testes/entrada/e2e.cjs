// Entrada própria do Escritório (09.12.2026): Face ID no telemóvel, palavra-passe no computador (sem e-mail).
// Ativa-se com a sessão do Cloudflare Access; depois de o Access ser apagado, só entra quem tiver Face ID ou a palavra-passe.
const {chromium,devices}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync(process.env.TOKENS||'/tmp/salao-tokens.json'));
const B='http://localhost:'+(process.env.PORT||8787),I='http://127.0.0.1:'+(Number(process.env.PORT||8787)+1)+'/',SH=process.env.SHOTS||'/tmp';
const ok=(c,m)=>{if(!c){console.log('FALHOU: '+m);process.exitCode=1}else console.log('ok  '+m)};
const W=(p,d)=>({method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify(d)});
async function faceId(ctx,page){const c=await ctx.newCDPSession(page);await c.send('WebAuthn.enable');
 await c.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});return c}
(async()=>{
 const b=await chromium.launch({args:['--no-proxy-server']});const errs=[];
 // 1) Sem sessão nenhuma: a porta está fechada
 const cx=await b.newContext({...devices['iPhone 13']});const p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await faceId(cx,p);
 await p.goto(B+'/escritorio');ok(p.url().startsWith(B+'/entrar?volta='),'sem sessão: /escritorio leva à entrada');
 ok(await p.evaluate(()=>fetch('/escritorio/api/state').then(r=>r.status))===401,'API sem sessão recusada (401)');
 await p.waitForSelector('#fid',{state:'visible'});ok(true,'telemóvel: botão «Entrar com Face ID»');
 ok(!(await p.isVisible('#email')),'sem campo de e-mail');
 await p.screenshot({path:SH+'/entrada-telemovel.png'});
 // 2) Ativar com a sessão do Access (como o Carlos fará antes de apagar o Access)
 await cx.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'localhost',path:'/'}]);
 await p.goto(B+'/entrar');await p.waitForSelector('#dentro',{state:'visible'});
 await p.click('#ativar');await p.waitForSelector('#msg:has-text("Face ID ativado")');ok(true,'Face ID ativado com a sessão do Access');
 await p.click('#criafixo');
 await p.fill('#n1','12345678');await p.fill('#n2','12345678');await p.click('#b4');await p.waitForSelector('#msg.err');ok(/fácil/.test(await p.textContent('#msg')),'palavra-passe fácil recusada');
 await p.fill('#n1','Wetzikon#2026');await p.fill('#n2','Wetzikon#2027');await p.click('#b4');await p.waitForSelector('#msg.err:has-text("não são iguais")');ok(true,'palavras-passe diferentes recusadas');
 await p.fill('#n2','Wetzikon#2026');await p.click('#b4');await p.waitForSelector('#msg:has-text("Palavra-passe guardada")');ok(true,'palavra-passe guardada');
 await p.screenshot({path:SH+'/entrada-ativar.png'});
 const keys=await (await fetch(I+'__keys')).json();const fk=keys.find(k=>k.startsWith('_entrada/fixo/'));
 ok(fk&&!(await (await fetch(I+encodeURIComponent(fk))).text()).includes('Wetzikon'),'a palavra-passe não fica guardada em claro');
 // 3) «Access apagado»: telemóvel entra só com Face ID
 await cx.clearCookies();
 await p.goto(B+'/escritorio');ok(p.url().startsWith(B+'/entrar'),'sem Access nem sessão: volta à entrada');
 await p.waitForSelector('#fid',{state:'visible'});await p.click('#fid');await p.waitForURL(B+'/escritorio',{timeout:8000});ok(true,'telemóvel: Face ID e abre o Escritório');
 {const st=await p.evaluate(()=>fetch('/escritorio/api/state').then(r=>r.status));ok(st!==401&&st!==403,'com sessão a API deixa entrar ('+st+')')}
 // 4) Computador: só a palavra-passe
 const pc=await b.newContext({viewport:{width:1440,height:900}});const q=await pc.newPage();q.on('pageerror',e=>errs.push(e.message));
 await q.goto(B+'/escritorio');await q.waitForSelector('#fixo',{state:'visible'});
 ok(!(await q.isVisible('#email'))&&!(await q.isVisible('#fid')),'computador sem Face ID: só a palavra-passe, sem e-mail');
 await q.screenshot({path:SH+'/entrada-computador.png'});
 await q.fill('#fixo','errada-123');await q.click('#b3');await q.waitForSelector('#msg.err');ok(/errada/.test(await q.textContent('#msg')),'palavra-passe errada recusada');
 await q.fill('#fixo','Wetzikon#2026');await q.click('#b3');await q.waitForURL(B+'/escritorio',{timeout:8000});ok(true,'computador entra com a palavra-passe');
 const ck=(await pc.cookies()).find(c=>c.name==='__Host-tl_sessao');ok(ck&&ck.httpOnly&&ck.secure,'sessão segura');
 for(let i=0;i<10;i++)await q.evaluate(()=>fetch('/entrar/fixo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({code:'nao-e-esta'})}));
 ok(await q.evaluate(()=>fetch('/entrar/fixo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({code:'Wetzikon#2026'})}).then(r=>r.status))===429,'depois de 10 tentativas bloqueia 15 minutos');
 await pc.close();
 // 5) Pedido de outro site recusado
 const r=await fetch(B+'/entrar/fixo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1',Origin:'https://mau.example'},body:'{"code":"x"}'});ok(r.status===403,'pedido de outro site recusado');
 // 6) A app do salão continua igual
 ok((await fetch(B+'/salao')).status!==500,'app do salão continua a responder');
 ok(!errs.length,'sem erros na página'+(errs.length?': '+errs.join(' | '):''));
 await b.close();
})().catch(e=>{console.log('FALHOU: '+e.stack);process.exitCode=1});
