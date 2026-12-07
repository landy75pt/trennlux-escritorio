// Teste ponta a ponta: escritório cria e liga a empresa, enche a demo, usa a app no telemóvel,
// confere a Express, testa o acesso de outro e-mail e apaga a demo.
const {chromium,devices}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync(''+(process.env.TOKENS||'/tmp/salao-tokens.json')+''));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{if(!c){console.log('FALHOU: '+m);process.exitCode=1}else console.log('ok  '+m)};
(async()=>{
 const b=await chromium.launch();
 const errs=[];
 const ctx=async(tok,opt={})=>{const c=await b.newContext(opt);await c.addInitScript(()=>addEventListener('DOMContentLoaded',()=>{if(window.__abrirForm===false)return;const st=document.createElement('style');st.textContent='#f.fechado>:not(.seg){display:revert!important}';document.head.append(st)}));await c.addCookies([{name:'CF_Authorization',value:tok,domain:'127.0.0.1',path:'/'}]);return c};
 // 1. Escritório: criar a empresa
 const office=await ctx(T.carlos,{viewport:{width:1100,height:900}});const a=await office.newPage();a.on('pageerror',e=>errs.push('admin: '+e.message));
 await a.goto(B+'/escritorio/salao');await a.waitForSelector('#co option',{state:'attached'});
 ok(await a.locator('#co').inputValue()!=='','lista de empresas carregada');
 await a.selectOption('#co','__nova');await a.click('#nc');await a.waitForSelector('#msg.ok:has-text("Empresa criada")');
 await a.waitForFunction(()=>/^[0-9a-f-]{36}$/.test(document.querySelector('#co').value),null,{timeout:5000}).catch(()=>{});
 const company=await a.locator('#co').inputValue();ok(/^[0-9a-f-]{36}$/.test(company),'empresa criada e escolhida: '+company);
 const officeState=await R2('trennlux/office/state.json');ok(officeState.clients[company]?.name&&officeState.clients[company].town==='Zürich','cliente em «Clientes» com morada');
 // 2. Ligar sem e-mail (demo só com o escritório) e encher a demo
 await a.click('#sv');await a.waitForSelector('#msg:has-text("Guardado")');
 await a.click('#dm');await a.waitForSelector('#msg:has-text("demonstração prontos")',{timeout:15000});
 await a.screenshot({path:(process.env.SHOTS||'/tmp')+'/01-admin.png',fullPage:true});
 let led=await R2('trennlux/express/'+company+'/ledger.json');
 const projs=Object.values(led.projects);
 ok(projs.length===2&&projs.every(p=>p.salon),'dois projetos da app na Express: '+projs.map(p=>p.name).join(' | '));
 const all=projs.flatMap(p=>p.rows);
 ok(all.length===17,'17 registos de demonstração passaram: '+all.length);
 const txt=JSON.stringify(led);ok(!/Ribeiro|Martins|Keller|Lopes|079 |Limpeza de pele/.test(txt),'nenhum nome, telefone ou nota de cliente na Express');
 const cash=projs.find(p=>p.salon==='cash'),tr=projs.find(p=>p.salon==='transit');
 ok(cash.rows.every(r=>(r.direction==='in'?r.soll:r.haben)==='1000'),'caixa: lado 1000 em todos');
 ok(tr.rows.every(r=>(r.direction==='in'?r.soll:r.haben)==='1090'),'TWINT/cartão/banco: lado 1090 em todos');
 const rent=tr.rows.find(r=>r.cents===125000);ok(rent&&rent.soll==='4100'&&rent.haben==='1090','renda 1250 → Soll 4100 / Haben 1090');
 const ahv=tr.rows.find(r=>r.cents===31200);ok(ahv&&ahv.soll==='2110','AHV própria → 2110');
 const prod=cash.rows.find(r=>r.cents===2800);ok(prod&&prod.soll==='1000'&&prod.haben==='6000','venda de produtos → 6000');
 const serv=cash.rows.find(r=>r.cents===6500);ok(serv&&serv.haben==='6200','tratamento → 6200');
 // Express (o ecrã do escritório) aceita os projetos: estado e saldos
 const ex=await a.evaluate(async([c,p])=>(await fetch('/escritorio/express/'+c+'/api?project='+p)).json(),[company,cash.id]);
 ok(ex.project&&ex.projects.length===2,'Express abre a empresa: '+ex.projects.map(p=>p.name+' = '+p.status).join(' | '));
 ok(ex.projects.every(p=>p.status==='pronto'),'projetos sem pendentes (prontos para conferir/concluir)');
 const xp=await office.newPage();xp.on('pageerror',e=>errs.push('express: '+e.message));
 await xp.goto(B+'/escritorio/express/'+company);await xp.waitForTimeout(2500);await xp.screenshot({path:(process.env.SHOTS||'/tmp')+'/08-express.png',fullPage:true});
 const pj=xp.getByText('Caixa do salão 2026').first();if(await pj.count()){await pj.click();await xp.waitForTimeout(2500);await xp.screenshot({path:(process.env.SHOTS||'/tmp')+'/09-express-caixa.png',fullPage:true})}
 // 3. App no telemóvel (vista do escritório com ?empresa)
 const phone=await ctx(T.carlos,{...devices['iPhone 13']});const m=await phone.newPage();m.on('pageerror',e=>errs.push('app: '+e.message));
 await m.goto(B+'/salao?empresa='+company);await m.waitForSelector('#st:has-text("Vista do escritório")');
 await m.waitForTimeout(500);await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/02-registar.png'});
 // registar TWINT 65 com tratamento da tabela
 await m.click('#g-trat .pk-btn');await m.waitForSelector('.pk-ov.on');
 const wide=await m.evaluate(()=>{const sh=document.querySelector('.pk-sh').getBoundingClientRect();const os=[...document.querySelectorAll('.pk-o')];return {w:sh.width,vw:innerWidth,one:os.every(o=>o.getBoundingClientRect().height<60),n:os.length}});
 ok(wide.w>=wide.vw-1&&wide.one&&wide.n>20,'lista de tratamentos a toda a largura, cada serviço numa linha ('+wide.n+')');
 await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/24-lista-tratamentos.png'});
 await m.click('.pk-o:has-text("Limpeza de pele"):has-text("65 CHF") >> nth=0');await m.waitForSelector('.pk-ov',{state:'detached'});
 ok(await m.inputValue('#valor')==='65.00','escolher na lista preenche o valor');
 await m.evaluate(v=>{const s=document.getElementById('met');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))},'twint');await m.click('#save');await m.waitForSelector('#tm:has-text("Registado")');
 // despesa em dinheiro
 await m.click('.seg button[data-k=out]');await m.fill('#valor','24.50');await m.selectOption('#cat','mat');await m.click('#c-via .chip[data-v=cash]');await m.fill('#desc','Lixas');await m.click('#save');await m.waitForSelector('#tm:has-text("24.50")');
 led=await R2('trennlux/express/'+company+'/ledger.json');
 const rows2=Object.values(led.projects).flatMap(p=>p.rows);
 ok(rows2.length===19,'os 2 registos novos chegaram logo à Express: '+rows2.length);
 ok(rows2.some(r=>r.cents===2450&&r.soll==='3800'&&r.haben==='1000'&&/Lixas/.test(r.description)),'despesa material 24.50 → 3800 / 1000');
 // Dinheiro selecionado por defeito; «Outra despesa» pede o que é
 ok(await m.locator('#c-via .chip[data-v=cash]').getAttribute('aria-pressed')==='true','depois de guardar, «Paguei com» volta a Dinheiro');
 await m.selectOption('#cat','other');ok(await m.locator('#cato').isVisible(),'«Outra despesa» mostra o campo para escrever');
 await m.fill('#valor','12');await m.click('#save');await m.waitForSelector('#tm:has-text("Escreva que despesa")');ok(true,'«Outra despesa» sem texto não é guardada');
 await m.fill('#cato','Toalhas');await m.click('#save');await m.waitForSelector('#tm:has-text("12.00")');
 led=await R2('trennlux/express/'+company+'/ledger.json');
 ok(Object.values(led.projects).flatMap(p=>p.rows).some(r=>r.cents===1200&&r.haben==='1000'&&/Toalhas/.test(r.description)),'outra despesa «Toalhas» 12.00 paga em dinheiro chegou à Express');
 // A despesa escrita fica como opção na lista (seletor largo)
 await m.click('#g-out .pk-btn');await m.waitForSelector('.pk-ov.on');
 ok(await m.locator('.pk-g:has-text("As suas despesas")').count()===1&&await m.locator('.pk-o:has-text("Toalhas")').count()===1,'«Toalhas» aparece em «As suas despesas»');
 await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/25-despesas-aprendidas.png'});
 await m.click('.pk-o:has-text("Toalhas")');await m.waitForSelector('.pk-ov',{state:'detached'});
 ok(await m.locator('#cato').isHidden()&&(await m.textContent('#g-out .pk-btn')).includes('Toalhas'),'escolher «Toalhas» não pede para escrever outra vez');
 await m.fill('#valor','8.50');await m.click('#save');await m.waitForSelector('#tm:has-text("8.50")');
 led=await R2('trennlux/express/'+company+'/ledger.json');
 ok(Object.values(led.projects).flatMap(p=>p.rows).some(r=>r.cents===850&&/Toalhas/.test(r.description)),'«Toalhas» 8.50 guardada e na Express');
 await m.selectOption('#cat','rent');
 await m.click('.seg button[data-k=in]');ok(await m.inputValue('#met')==='twint','«Como pagou a cliente» começa em TWINT');
 // marcações: cliente existente (autocompletar) e cliente nova
 await m.goto(B+'/salao?empresa='+company+'#marcacoes');await m.waitForSelector('#ag .ap');
 await m.fill('#an','sofia martins');await m.dispatchEvent('#an','input');
 ok(await m.inputValue('#at')==='078 655 21 90','autocompletar preencheu o telemóvel');
 ok(await m.locator('#acl').isHidden(),'consentimento não é pedido de novo para cliente da lista');
 await m.fill('#ah','15:00');await m.selectOption('#as',{label:'Mini-facial · 40 CHF'});await m.click('#fa .btn');await m.waitForSelector('#tm:has-text("Marcação guardada")');
 await m.fill('#an','Carla Nunes');await m.dispatchEvent('#an','input');
 ok(await m.locator('#anx').textContent()==='+ Nova cliente: fica na sua lista de clientes.','nome novo mostra «+ Nova cliente»');
 await m.fill('#at','079 111 22 33');await m.fill('#ah','17:00');await m.click('#fa .btn');await m.waitForSelector('#tm:has-text("Confirme primeiro")');
 await m.check('#ac');await m.click('#fa .btn');await m.waitForSelector('#tm:has-text("Marcação guardada")');
 let st=await R2('trennlux/salao/'+company+'/state.json');
 ok(Object.values(st.clientes).some(c=>c.nome==='Carla Nunes'&&c.tel==='079 111 22 33'),'cliente nova guardada na lista');
 ok(Object.values(st.agenda).filter(x=>x.cliente==='Sofia Martins').length===2,'marcação com cliente existente usa o mesmo registo');
 await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/03-marcacoes.png',fullPage:true});await m.click('nav a[href="#clientes"]');await m.waitForTimeout(300);ok((await m.textContent('#cll')).includes('Carla Nunes'),'separador Clientes mostra a lista');await m.click('nav a[href="#marcacoes"]');await m.waitForTimeout(300);
 {const fc=await b.newContext({...devices['iPhone 13']});await fc.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);const fp=await fc.newPage();await fp.goto(B+'/salao?empresa='+company);await fp.waitForSelector('#st:has-text("Vista")');
 ok(!(await fp.isVisible('#valor'))&&await fp.isVisible('#f .seg'),'Registar abre só com Entradas / Saídas');
 await fp.click('.seg button[data-k=in]');ok(await fp.isVisible('#valor'),'ao tocar em Entradas abre o resto');
 await fp.fill('#valor','5');await fp.click('#save');await fp.waitForTimeout(1500);ok(!(await fp.isVisible('#valor')),'depois de «Recebido» volta a fechar');await fc.close()}
 // recebido a partir da marcação + recibo
 await m.click('nav a[href="#registar"]');await m.waitForSelector('#v-registar:not([hidden])');await m.fill('#valor','40');await m.evaluate(v=>{const s=document.getElementById('met');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))},'cash');await m.click('#save');await m.waitForSelector('#tm:has-text("Registado")');
 await m.locator('#hoje [data-rec]').first().click();await m.waitForSelector('#md.on');await m.waitForTimeout(400);await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/04-recibo.png'});
 st=await R2('trennlux/salao/'+company+'/state.json');ok(Object.values(st.mov).some(x=>/^\d{4}-0001$/.test(x.recibo||'')),'recibo numerado e guardado');
 await m.click('#mdx');await m.goto(B+'/salao?empresa='+company+'#movimentos');await m.waitForSelector('#tb tr');await m.screenshot({path:(process.env.SHOTS||'/tmp')+'/05-movimentos.png'});
 // apagar um registo → sai da Express
 const before=Object.values((await R2('trennlux/express/'+company+'/ledger.json')).projects).flatMap(p=>p.rows).length;
 await m.locator('#tb [data-del]').first().click();await m.waitForSelector('#tm:has-text("apagado")');
 const after=Object.values((await R2('trennlux/express/'+company+'/ledger.json')).projects).flatMap(p=>p.rows).length;
 ok(after===before-1,'registo apagado na app sai da Express ('+before+' → '+after+')');
 // 4. Correção do escritório na Express fica, mesmo que a app volte a sincronizar
 led=await R2('trennlux/express/'+company+'/ledger.json');const cp=Object.values(led.projects).find(p=>p.salon==='cash');const target=cp.rows.find(r=>r.cents===2800);
 let exr=await a.evaluate(async([c,p])=>(await fetch('/escritorio/express/'+c+'/api?project='+p)).json(),[company,cp.id]);
 const upd=await a.evaluate(async([c,p,rev,row])=>{const r=await fetch('/escritorio/express/'+c+'/api?project='+p,{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({rev,action:'row',row,soll:'1000',haben:'6200',confirm:true})});return [r.status,await r.json()]},[company,cp.id,exr.rev,target.id]);
 ok(upd[0]===200,'escritório corrige a conta de uma linha na Express');
 await a.click('#sy');await a.waitForSelector('#msg:has-text("Sincronizado")');
 led=await R2('trennlux/express/'+company+'/ledger.json');const kept=Object.values(led.projects).flatMap(p=>p.rows).find(r=>r.id===target.id);
 ok(kept&&kept.haben==='6200','correção do escritório mantém-se depois de sincronizar');
 // 5. Acesso: e-mail sem ligação não entra; e-mail ligado só vê /salao da sua empresa
 const stranger=await ctx(T.outra);const s1=await stranger.newPage();const r1=await s1.goto(B+'/salao');ok(r1.status()===403,'e-mail desconhecido: /salao recusado');
 await a.fill('#em','marisa@salao.test');await a.click('#sv');await a.waitForSelector('#msg:has-text("Guardado")');
 const mar=await ctx(T.marisa);const s2=await mar.newPage();
 ok((await s2.goto(B+'/salao')).status()===200,'e-mail ligado abre /salao');
 {const r=await s2.goto(B+'/escritorio');ok(r.status()===401||s2.url().startsWith(B+'/entrar'),'e-mail ligado NÃO abre o escritório (vai para a entrada)')}
 {const r=await s2.goto(B+'/escritorio/salao/api');ok(r.status()===401||s2.url().startsWith(B+'/entrar'),'e-mail ligado NÃO abre a configuração (vai para a entrada)')}
 {const r=await s2.goto(B+'/escritorio/express/'+company+'/api');ok(r.status()===401||s2.url().startsWith(B+'/entrar'),'e-mail ligado NÃO abre a Express (vai para a entrada)')}
 const other=await s2.evaluate(async id=>(await fetch('/salao/api?empresa='+id)).json(),T.OUTRA);ok(other.mov&&Object.keys(other.mov).length>0,'?empresa= é ignorado: continua a ver só a sua empresa');
 const forged=await s2.evaluate(async()=>(await fetch('/salao/api',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status);ok(forged===403,'escrita sem cabeçalho de proteção recusada');
 const bad=await s2.evaluate(async()=>(await fetch('/salao/api',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({col:'mov',op:'put',id:'abcdefg',doc:{tipo:'in',valor:-5,data:'2026-12-05',metodo:'cash',rubrica:'serv'}})})).status);ok(bad===422,'valor negativo recusado');
 await a.fill('#em','');await a.click('#sv');await a.waitForSelector('#msg:has-text("Guardado")');
 ok((await s2.goto(B+'/salao')).status()===403,'sem e-mail ligado volta a ficar só para o escritório');
 // 6. Projeto concluído: registo novo não entra e o escritório é avisado
 led=await R2('trennlux/express/'+company+'/ledger.json');const tp=Object.values(led.projects).find(p=>p.salon==='transit');tp.closed='concluído';
 await fetch(I+encodeURIComponent('trennlux/express/'+company+'/ledger.json'),{method:'PUT',body:JSON.stringify(led)});
 await m.goto(B+'/salao?empresa='+company);await m.waitForSelector('#st:has-text("Vista")');await m.fill('#valor','20');await m.evaluate(v=>{const s=document.getElementById('met');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))},'twint');await m.click('#save');await m.waitForSelector('#tm:has-text("Registado")');
 await a.goto(B+'/escritorio/salao');await a.selectOption('#co',company);await a.waitForTimeout(300);
 ok(/está concluído/.test(await a.locator('#info').textContent()),'aviso no escritório: projeto concluído com registos por passar');
 tp.closed=null;await fetch(I+encodeURIComponent('trennlux/express/'+company+'/ledger.json'),{method:'PUT',body:JSON.stringify(led)});
 await a.click('#sy');await a.waitForSelector('#msg:has-text("Sincronizado")');
 // 7. Apagar a demonstração
 await a.click('#dc');await a.waitForSelector('#msg:has-text("apagados")');
 led=await R2('trennlux/express/'+company+'/ledger.json');st=await R2('trennlux/salao/'+company+'/state.json');
 const left=Object.values(led.projects).flatMap(p=>p.rows);
 ok(Object.keys(st.mov).every(id=>!id.startsWith('demo'))&&Object.keys(st.clientes).every(id=>!id.startsWith('demo')),'demo apagada na app');
 ok(left.length===Object.keys(st.mov).length,'Express fica só com os registos reais ('+left.length+')');
 await a.screenshot({path:(process.env.SHOTS||'/tmp')+'/06-admin-final.png',fullPage:true});
 // Modo escuro e ecrã largo
 const dark=await ctx(T.carlos,{viewport:{width:1100,height:850},colorScheme:'dark'});const d=await dark.newPage();d.on('pageerror',e=>errs.push('dark: '+e.message));
 await d.goto(B+'/salao?empresa='+company);await d.waitForSelector('#st:has-text("Vista")');await d.screenshot({path:(process.env.SHOTS||'/tmp')+'/07-escuro.png'});
 ok(errs.length===0,'sem erros de JavaScript nas páginas'+(errs.length?': '+errs.join(' | '):''));
 await b.close();
})().catch(e=>{console.log('ERRO',e);process.exit(1)});
