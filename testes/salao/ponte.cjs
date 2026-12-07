// Teste da ponte do endereço Taskio (marisa.taskio.ch → Render/Next proxy.ts → Access → Worker).
// Precisa: servidor.mjs (8787), o simulador do Access (8790), o Taskio em next dev (3000) e um HTTPS em 8443.
const {chromium,devices}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync(process.env.TOKENS||'/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',M='https://marisa.taskio.ch';
const SH=process.env.SHOTS||'/tmp';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{if(!c){console.log('FALHOU: '+m);process.exitCode=1}else console.log('ok  '+m)};
(async()=>{
 const b=await chromium.launch({args:['--host-resolver-rules=MAP *.taskio.ch:443 127.0.0.1:8443','--no-proxy-server']});
 const errs=[];
 // Escritório: criar e ligar a empresa, criar código
 const oc=await b.newContext({viewport:{width:1100,height:1000}});await oc.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const a=await oc.newPage();a.on('pageerror',e=>errs.push('admin: '+e.message));
 await a.goto(B+'/escritorio/salao');await a.waitForSelector('#co option',{state:'attached'});
 await a.selectOption('#co','__nova');await a.click('#nc');await a.waitForSelector('#msg.ok:has-text("Empresa criada")');
 await a.waitForFunction(()=>/^[0-9a-f-]{36}$/.test(document.querySelector('#co').value));
 const company=await a.locator('#co').inputValue();
 await a.click('#sv');await a.waitForSelector('#msg:has-text("Guardado")');
 ok(await a.isVisible('#cc'),'botão «Criar código de acesso» na empresa ligada');
 await a.click('#cc');await a.waitForSelector('#msg.bad:has-text("Indica primeiro o endereço")');ok(true,'sem endereço não cria código');
 await a.fill('#sub','www');await a.click('#sv');await a.waitForSelector('#msg.bad:has-text("Endereço inválido")');ok(true,'endereço reservado (www) recusado');
 await a.fill('#sub','marisa');await a.click('#sv');await a.waitForSelector('#msg.ok:has-text("Guardado")');
 ok((await R2('trennlux/salao/config.json')).salons[company].host==='marisa.taskio.ch','endereço marisa.taskio.ch guardado na empresa');
 await a.click('#cc');await a.waitForSelector('#cv');
 const code=await a.textContent('#cv'),link=await a.getAttribute('#cl','href');
 ok(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(code),'código criado: formato XXXX-XXXX-XXXX-XXXX');
 ok(link===M+'/salao/entrar?k='+code,'link com o endereço Taskio');
 await a.screenshot({path:SH+'/20-escritorio-codigo.png',fullPage:true});
 const cfg=await R2('trennlux/salao/config.json');ok(!JSON.stringify(cfg).includes(code.replace(/-/g,'')),'o código não fica guardado em claro');
 // Guardar e-mails não apaga os códigos
 await a.click('#sv');await a.waitForSelector('#msg:has-text("Guardado")');
 ok((await R2('trennlux/salao/config.json')).salons[company].codes.length===1,'«Guardar» mantém o código');
 // O código não serve noutro endereço Taskio
 const oc2=await b.newContext({...devices['iPhone 13'],ignoreHTTPSErrors:true});const o2=await oc2.newPage();
 await o2.goto('https://ana.taskio.ch/salao/entrar?k='+code);ok(await o2.isVisible('text=Este código não é válido'),'o código da Marisa não abre ana.taskio.ch');
 await o2.goto('https://www.taskio.ch/salao');ok(!(await o2.isVisible('input[name=k]')),'www.taskio.ch não é tratado como app de cliente');await oc2.close();
 // Telemóvel
 const pc=await b.newContext({...devices['iPhone 13'],ignoreHTTPSErrors:true});const m=await pc.newPage();m.on('pageerror',e=>errs.push('app: '+e.message));
 await m.goto(M+'/');ok(m.url()===M+'/salao','marisa.taskio.ch abre /salao');
 ok(await m.isVisible('input[name=k]'),'sem sessão aparece a entrada com código');
 const html=await m.content();ok(!/trennlux/i.test(html),'nenhum «Trennlux» na página de entrada');
 await m.screenshot({path:SH+'/21-entrada-codigo.png'});
 await m.fill('input[name=k]','AAAA-BBBB-CCCC-DDDD');await m.click('button');
 ok(await m.isVisible('text=Este código não é válido'),'código errado recusado');
 const st_=u=>m.evaluate(u=>fetch(u).then(r=>r.status),u);ok(await st_('/escritorio')===404,'/escritorio não existe no endereço Taskio');
 ok(await st_('/salao/api')===401,'API sem sessão recusada');
 await m.goto(link);await m.waitForURL(M+'/salao');
 await m.waitForSelector('#tk',{state:'hidden',timeout:6000}).catch(()=>{});
 await m.waitForTimeout(600);
 const ck=(await pc.cookies()).find(c=>c.name==='salao_k');
 ok(ck&&ck.httpOnly&&ck.secure&&ck.path==='/salao'&&ck.expires*1000>Date.now()+300*86400000,'link abre a app e fica ligada (cookie seguro de 400 dias)');
 ok(!/trennlux/i.test(await m.content()),'nenhum «Trennlux» na app');
 await m.screenshot({path:SH+'/22-app-pelo-taskio.png'});
 // Registar uma receita pela ponte
 await m.fill('#valor','42');
 const before=Object.keys((await R2('trennlux/salao/'+company+'/state.json'))?.mov||{}).length;
 await m.click('#save');await m.waitForSelector('#tm:has-text("Guardado")',{timeout:8000}).catch(()=>{});await m.waitForTimeout(800);
 const st=await R2('trennlux/salao/'+company+'/state.json');
 ok(Object.keys(st?.mov||{}).length===before+1&&Object.values(st.mov).some(x=>x.valor===42),'receita de 42.00 guardada pela ponte');
 const led=await R2('trennlux/express/'+company+'/ledger.json');ok(JSON.stringify(led).includes('42'),'e chegou à Express');
 // Mudar o código na app
 await m.goto(M+'/salao');await m.waitForSelector('#tk',{state:'hidden',timeout:6000}).catch(()=>{});
 await m.click('#mc');await m.waitForSelector('#mcov.on');
 await m.fill('#mc1','999999');await m.fill('#mc2','482913');await m.fill('#mc3','482913');await m.click('#mcs');await m.waitForSelector('#mce:has-text("atual não está certo")');ok(true,'mudar código: atual errado recusado');
 await m.fill('#mc1',code);await m.fill('#mc2','123456');await m.fill('#mc3','123456');await m.click('#mcs');await m.waitForSelector('#mce:has-text("menos fácil")');ok(true,'mudar código: 123456 recusado');
 await m.fill('#mc2','482913');await m.fill('#mc3','482914');await m.click('#mcs');await m.waitForSelector('#mce:has-text("não são iguais")');ok(true,'mudar código: repetição diferente recusada');
 await m.fill('#mc3','482913');await m.screenshot({path:SH+'/28-mudar-codigo.png'});await m.click('#mcs');await m.waitForSelector('#tm:has-text("Código mudado")');ok(true,'código mudado para 482913');
 await m.goto(M+'/salao');ok(!(await m.isVisible('input[name=k]')),'continua ligada depois de mudar');
 const o3=await (await b.newContext({...devices['iPhone 13'],ignoreHTTPSErrors:true})).newPage();
 await o3.goto(M+'/salao/entrar?k='+code);ok(await o3.isVisible('text=Este código não é válido'),'o código antigo deixa de servir');
 await o3.goto(M+'/salao/entrar?k=482913');await o3.waitForURL(M+'/salao');ok(!(await o3.isVisible('input[name=k]')),'o código novo entra');
 // Reabrir (como a app no ecrã) continua ligada
 await m.goto(M+'/salao');ok(!(await m.isVisible('input[name=k]')),'ao reabrir continua ligada');
 // Outro e-mail do Access sem ponte continua a não entrar; pedido direto sem token recusado
 const d=await fetch(B+'/salao',{headers:{'X-Salao-Host':'marisa.taskio.ch'}});ok(d.status===403,'Worker direto sem token do Access: recusado');
 // Anular
 await a.click('#cr');await a.waitForSelector('#msg:has-text("Códigos anulados")');
 await m.goto(M+'/salao');ok(await m.isVisible('input[name=k]'),'depois de anular, volta a pedir código');
 ok(!errs.length,'sem erros de JavaScript'+(errs.length?': '+errs.join(' | '):''));
 await b.close();
})();
