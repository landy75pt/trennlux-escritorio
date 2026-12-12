// Novo cliente: número REDE seguinte, Vorname e Name primeiro, localidade pelo PLZ, idioma pela nacionalidade.
// node testes/salao/servidor.mjs &   depois   node testes/numero-cliente/e2e.cjs   (SHOTS=pasta guarda capturas)
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',K='trennlux/office/state.json';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
(async()=>{
 // Clientes já registados (como vêm da lista REDE): 1, 2, 245 e um sem número.
 const st={visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:'',...await R2(K)};
 Object.assign(st.clients,{a:{id:'a',name:'Fernandes Da Silva Jose Carlos',redeNo:'1',title:'Senhor',street:'Bahnhofstrasse 5',postcode:'8620',town:'Wetzikon ZH'},b:{id:'b',name:'Bruno Costa',redeNo:'2'},c:{id:'c',name:'Carla Dias',redeNo:'245'},d:{id:'d',name:'Sem Número'}});
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(B+'/escritorio?area=clientes');await p.click('button[data-act="edit"]:has-text("Novo cliente")');
 const F=n=>'#fields [name="'+n+'"]';
 await p.waitForSelector(F('redeNo'));
 const names=await p.$$eval('#fields input,#fields textarea',e=>e.filter(x=>x.type!=='hidden'&&!x.hidden).map(x=>x.name));
 ok(names[0]==='firstName'&&names[1]==='lastName','começa por Vorname e Name: '+names.join(', '));
 ok(!names.includes('title'),'sem Tratamento');
 ok(await p.inputValue(F('redeNo'))==='246','número proposto: '+await p.inputValue(F('redeNo')));
 await p.fill(F('firstName'),'Diana');await p.fill(F('lastName'),'Teste Ferreira');
 await p.fill(F('street'),'Usterstrasse 10');await p.fill(F('postcode'),'8620');
 ok(await p.inputValue(F('town'))==='Wetzikon','PLZ 8620 → '+await p.inputValue(F('town')));
 ok(await p.inputValue(F('nationality'))==='Portuguesa'&&await p.inputValue(F('language'))==='Português','já vem Portuguesa / Português');
 await p.fill(F('nationality'),'Espanhola');
 ok(await p.inputValue(F('language'))==='Espanhol'&&await p.$eval('#clientLanguages option',o=>o.value)==='Espanhol','Espanhola → Espanhol em primeiro');
 await p.fill(F('nationality'),'Portuguesa');
 ok(await p.inputValue(F('language'))==='Português'&&await p.$eval('#clientLanguages option',o=>o.value)==='Português','Portuguesa → Português em primeiro');
 await p.fill(F('postcode'),'8000');await p.fill(F('postcode'),'8004');
 ok(await p.inputValue(F('town'))==='Zürich','PLZ 8004 → '+await p.inputValue(F('town')));
 await p.fill(F('postcode'),'8620');
 await p.screenshot({path:S+'novo-cliente.png'});
 await p.click('#form [type=submit]');await p.waitForTimeout(800);
 let s2=await R2(K);const n=Object.values(s2.clients).find(x=>x.firstName==='Diana');
 ok(n&&n.name==='Teste Ferreira Diana'&&n.lastName==='Teste Ferreira'&&n.redeNo==='246'&&n.town==='Wetzikon'&&n.nationality==='Portuguesa'&&n.language==='Português','gravado: '+JSON.stringify(n));
 // O «Novo currículo» usa o Vorname e o Name da ficha.
 await p.goto(B+'/escritorio/rav/curriculo');await p.waitForSelector('#cvFind');await p.fill('#cvFind','diana');await p.click('[data-pick="'+n.id+'"]');
 await p.waitForFunction(()=>document.querySelector('[name="person.firstName"]').value);
 ok(await p.inputValue('[name="person.firstName"]')==='Diana'&&await p.inputValue('[name="person.lastName"]')==='Teste Ferreira','currículo: Vorname e Name certos');
 ok(await p.inputValue('[name="person.town"]')==='Wetzikon'&&await p.inputValue('[name="person.nationality"]')==='Portugiesisch','currículo: localidade e nacionalidade da ficha');
 // Ficha antiga: abre com o nome todo em Name, guarda sem perder nada (Tratamento incluído).
 await p.goto(B+'/escritorio?area=clientes&cliente=a');await p.click('button[data-act="edit"][data-id="a"]');
 await p.waitForSelector(F('lastName'));
 ok(await p.inputValue(F('lastName'))==='Fernandes Da Silva Jose Carlos'&&await p.inputValue(F('firstName'))==='','ficha antiga: nome todo em Name');
 await p.screenshot({path:S+'ficha-antiga.png'});
 await p.click('#form [type=submit]');await p.waitForTimeout(800);
 s2=await R2(K);const a=s2.clients.a;
 ok(a.name==='Fernandes Da Silva Jose Carlos'&&a.title==='Senhor'&&a.street==='Bahnhofstrasse 5'&&a.town==='Wetzikon ZH'&&a.redeNo==='1','ficha antiga sem perder dados: '+JSON.stringify(a));
 // Servidor: cliente novo enviado sem número fica com o seguinte; pedidos só com nome continuam a funcionar.
 const r=await p.evaluate(async()=>{await change('client',{name:'Eva Sem Campo',redeNo:''});return Object.values(state.clients).find(x=>x.name==='Eva Sem Campo')?.redeNo});
 ok(r==='247','servidor atribui o seguinte quando vem vazio: '+r);
 ok(!s2.clients.d.redeNo,'outras fichas sem mudanças');
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
