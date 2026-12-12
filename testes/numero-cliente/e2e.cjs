// Novo cliente: o número REDE vem preenchido com o seguinte ao último registado.
// node testes/salao/servidor.mjs &   depois   node testes/numero-cliente/e2e.cjs   (SHOTS=pasta guarda capturas)
const {chromium}=require('playwright');const fs=require('fs');
const T=JSON.parse(fs.readFileSync('/tmp/salao-tokens.json'));
const B='http://127.0.0.1:8787',I='http://127.0.0.1:8788/',S=(process.env.SHOTS||'/tmp')+'/',K='trennlux/office/state.json';
const R2=async k=>JSON.parse(await (await fetch(I+encodeURIComponent(k))).text());
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
(async()=>{
 // Clientes já registados: 1, 2, 245 e um sem número.
 const st={visits:[],payments:[],notes:[],documents:[],audit:[],timer:null,rate:120,issuer:'TRENNLUX',address:'',...await R2(K)};
 Object.assign(st.clients,{a:{id:'a',name:'Ana Silva',redeNo:'1'},b:{id:'b',name:'Bruno Costa',redeNo:'2'},c:{id:'c',name:'Carla Dias',redeNo:'245'},d:{id:'d',name:'Sem Número'}});
 await fetch(I+encodeURIComponent(K),{method:'PUT',body:JSON.stringify(st)});
 const b=await chromium.launch();const c=await b.newContext({viewport:{width:1440,height:1000}});
 await c.addCookies([{name:'CF_Authorization',value:T.carlos,domain:'127.0.0.1',path:'/'}]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(B+'/escritorio?area=clientes');await p.click('button[data-act="edit"]:has-text("Novo cliente")');
 await p.waitForSelector('#fields [name="redeNo"]');
 ok(await p.inputValue('[name="redeNo"]')==='246','número proposto: '+await p.inputValue('[name="redeNo"]'));
 await p.fill('#fields [name="name"]','Diana Teste');
 await p.screenshot({path:S+'novo-cliente.png'});
 await p.click('#form [type=submit]');await p.waitForTimeout(800);
 let s2=await R2(K);ok(Object.values(s2.clients).some(x=>x.name==='Diana Teste'&&x.redeNo==='246'),'gravado com o n.º 246');
 // Editar uma ficha existente não muda o número dela.
 await p.goto(B+'/escritorio?area=clientes&cliente=a');
 // Servidor: cliente novo enviado sem número fica com o seguinte.
 const r=await p.evaluate(async()=>{await change('client',{name:'Eva Sem Campo',redeNo:''});return Object.values(state.clients).find(x=>x.name==='Eva Sem Campo')?.redeNo});
 ok(r==='247','servidor atribui o seguinte quando vem vazio: '+r);
 s2=await R2(K);ok(s2.clients.a.redeNo==='1'&&!s2.clients.d.redeNo,'fichas antigas sem mudanças');
 ok(!errs.length,'sem erros na página '+errs.join(' | '));
 await b.close();
})();
