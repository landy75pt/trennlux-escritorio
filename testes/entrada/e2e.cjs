// Entrada própria do Escritório: código por e-mail, Face ID (autenticador virtual), Access continua a valer.
const {chromium,devices}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync(process.env.TOKENS||'/tmp/salao-tokens.json'));
const B='http://localhost:8787',I='http://127.0.0.1:8788/',MAILS=process.env.RESEND_SIMULADO,SH=process.env.SHOTS||'/tmp';
const ok=(c,m)=>{if(!c){console.log('FALHOU: '+m);process.exitCode=1}else console.log('ok  '+m)};
const lastCode=()=>{const l=fs.readFileSync(MAILS,'utf8').trim().split('\n').pop();return JSON.parse(l).text.match(/\b(\d{6})\b/)[1]};
const nMails=()=>fs.existsSync(MAILS)?fs.readFileSync(MAILS,'utf8').trim().split('\n').filter(Boolean).length:0;
async function faceId(ctx,page){const c=await ctx.newCDPSession(page);await c.send('WebAuthn.enable');
 await c.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});return c}
(async()=>{
 const b=await chromium.launch({args:['--no-proxy-server']});const errs=[];
 // 1) Sem sessão: o Escritório abre a entrada nova
 const cx=await b.newContext({...devices['iPhone 13']});const p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await faceId(cx,p);
 await p.goto(B+'/escritorio');ok(p.url().startsWith(B+'/entrar?volta='),'sem sessão: /escritorio leva à entrada');
 await p.waitForSelector('#fid',{state:'visible'});ok(true,'botão «Entrar com Face ID» visível');
 await p.screenshot({path:SH+'/entrada-telemovel.png'});
 ok(await p.evaluate(()=>fetch('/escritorio/api/state').then(r=>r.status))===401,'API sem sessão recusada (401)');
 // Face ID ainda não ativado
 await p.click('#fid');await p.waitForSelector('#msg.err');ok(/não está ativado|cancelado/.test(await p.textContent('#msg')),'Face ID não ativado é recusado: '+await p.textContent('#msg'));
 // 2) E-mail não autorizado: mesma resposta, nenhum e-mail enviado
 const n0=nMails();await p.fill('#email','intrusa@exemplo.test');await p.click('#b1');await p.waitForSelector('#f2',{state:'visible'});
 ok(nMails()===n0,'e-mail não autorizado: nada é enviado (e não se revela)');
 await p.click('#outro');
 // 3) Código por e-mail
 await p.fill('#email','Carlos@Escritorio.test');await p.click('#b1');await p.waitForSelector('#f2',{state:'visible'});
 ok(nMails()===n0+1,'código enviado pelo Resend');const m=JSON.parse(fs.readFileSync(MAILS,'utf8').trim().split('\n').pop());
 ok(m.to[0]==='carlos@escritorio.test'&&/info@trennlux\.ch/.test(m.from),'de info@trennlux.ch para o e-mail autorizado');
 await p.screenshot({path:SH+'/entrada-codigo.png'});
 const code=lastCode();
 await p.fill('#code',code==='000000'?'111111':'000000');await p.waitForSelector('#msg.err');ok(/errado/.test(await p.textContent('#msg')),'código errado recusado');
 await p.fill('#code',code);await p.waitForSelector('#dentro',{state:'visible'});
 const ck=(await cx.cookies()).find(c=>c.name==='__Host-tl_sessao');
 ok(ck&&ck.httpOnly&&ck.secure&&ck.expires*1000>Date.now()+80*864e5,'sessão segura de 90 dias');
 ok(await p.isVisible('#ativar'),'depois do código propõe «Ativar Face ID»');
 await p.screenshot({path:SH+'/entrada-ativar.png'});
 // 4) Ativar Face ID
 await p.click('#ativar');await p.waitForSelector('#msg:has-text("Face ID ativado")');ok(true,'Face ID ativado');
 ok(await p.evaluate(()=>fetch('/escritorio').then(r=>r.status))===200,'com sessão o Escritório abre');
 // código usado não volta a servir
 ok(await p.evaluate(c=>fetch('/entrar/verificar',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({email:'carlos@escritorio.test',code:c})}).then(r=>r.status),code)===401,'o mesmo código não serve duas vezes');
 // 5) Sair e entrar com Face ID
 await p.evaluate(()=>fetch('/entrar/sair',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:'{}'}));
 await p.goto(B+'/escritorio');ok(p.url().startsWith(B+'/entrar'),'depois de sair volta à entrada');
 await p.waitForSelector('#fid',{state:'visible'});await p.click('#fid');await p.waitForURL(B+'/escritorio',{timeout:8000});
 ok(true,'Face ID: um toque e abre o Escritório');
 // 5b) Código fixo (computador sem Face ID)
 await p.goto(B+'/entrar');await p.click('#criafixo');
 await p.fill('#n1','123456');await p.fill('#n2','123456');await p.click('#b4');await p.waitForSelector('#msg.err');ok(/fácil/.test(await p.textContent('#msg')),'código fácil recusado');
 await p.fill('#n1','482915');await p.fill('#n2','482916');await p.click('#b4');await p.waitForSelector('#msg.err:has-text("não são iguais")');ok(true,'códigos diferentes recusados');
 await p.fill('#n2','482915');await p.click('#b4');await p.waitForSelector('#msg:has-text("Código fixo guardado")');ok(true,'código fixo guardado');
 await p.screenshot({path:SH+'/entrada-criar-fixo.png'});
 const keys=await (await fetch(I+'__keys')).json();const fk=keys.find(k=>k.startsWith('_entrada/fixo/'));
 ok(fk&&!(await (await fetch(I+encodeURIComponent(fk))).text()).includes('482915'),'o código fixo não fica guardado em claro');
 await p.evaluate(()=>fetch('/entrar/sair',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:'{}'}));
 const pc=await b.newContext({viewport:{width:1440,height:900}});const q=await pc.newPage();q.on('pageerror',e=>errs.push(e.message));
 await q.goto(B+'/escritorio');await q.click('#usafixo');await q.fill('#email3','carlos@escritorio.test');await q.fill('#fixo','000000');await q.click('#b3');
 await q.waitForSelector('#msg.err');ok(/errado/.test(await q.textContent('#msg')),'código fixo errado recusado');
 await q.screenshot({path:SH+'/entrada-fixo-computador.png'});
 await q.fill('#fixo','482915');await q.click('#b3');await q.waitForURL(B+'/escritorio',{timeout:8000});ok(true,'computador entra com o código fixo');
 for(let i=0;i<6;i++)await q.evaluate(()=>fetch('/entrar/fixo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({email:'carlos@escritorio.test',code:'111222'})}));
 ok(await q.evaluate(()=>fetch('/entrar/fixo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({email:'carlos@escritorio.test',code:'482915'})}).then(r=>r.status))===429,'depois de várias tentativas bloqueia 15 minutos');
 await pc.close();
 // 6) Sem Origin certo, recusado
 const r=await fetch(B+'/entrar/codigo',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1',Origin:'https://mau.example'},body:'{"email":"carlos@escritorio.test"}'});ok(r.status===403,'pedido de outro site recusado');
 // 7) Access continua a valer (enquanto estiver ligado)
 const ax=await b.newContext();await ax.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'localhost',path:'/'}]);const a=await ax.newPage();
 const ra=await a.goto(B+'/escritorio');ok(ra.status()===200&&a.url()===B+'/escritorio','com o Access: entra como hoje');
 await a.goto(B+'/entrar');ok(await a.isVisible('#dentro'),'com o Access: /entrar mostra «Ativar Face ID»');
 // 8) Computador
 const dx=await b.newContext({viewport:{width:1440,height:900}});const d=await dx.newPage();await d.goto(B+'/escritorio');await d.waitForTimeout(400);await d.screenshot({path:SH+'/entrada-computador.png'});
 ok(!errs.length,'sem erros na página'+(errs.length?': '+errs.join(' | '):''));
 await b.close();
})().catch(e=>{console.log('FALHOU: '+e.stack);process.exitCode=1});
