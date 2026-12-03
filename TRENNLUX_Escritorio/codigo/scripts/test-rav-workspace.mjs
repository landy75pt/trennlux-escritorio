import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../dist/server/index.js';

const origin='https://office.example';
const url=new URL('/escritorio/rav',origin);
const demo={id:'demo',name:'José Exemplo',active:true,profile:{dob:'1980-01-02'},rules:[],docs:[],apps:[]};
const response=await worker.fetch(new Request(url,{headers:{'oai-authenticated-user-id':'reader'}}),{RAV_EXTRA_LOGIN:'paused'});
const html=await response.text();
assert.equal(response.status,200);
assert.match(html,/<aside id="side">/);
assert.match(html,/<ul id="matches" aria-label="Lista de clientes">/);
assert.doesNotMatch(html,/<iframe[^>]+src=["']\/["']/);
const unauthorized=await worker.fetch(new Request(origin+'/escritorio/rav?cliente=demo'),{});
assert.equal(new URL(unauthorized.headers.get('location')).searchParams.get('return_to'),'/escritorio/rav?cliente=demo');

const elements=new Map();
const get=id=>{
 if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',addEventListener(){},focus(){},querySelectorAll(){return []},replaceChildren(){this.innerHTML=''}});
 return elements.get(id);
};
const document={getElementById:get,addEventListener(){},querySelectorAll(){return []}};
const history={pushState(_,__,path){url.href=new URL(path,origin).href}};
const ctx=vm.createContext({
 document,location:url,history,window:{addEventListener(){}},URLSearchParams,
 sessionStorage:{getItem(){return null}},setInterval(){},
 fetch:async(path,options)=>{
  assert.equal(path,'/api/clients');
  assert.equal(options.method,undefined);
  return Response.json([demo]);
 }
});
const run=code=>vm.runInContext(code,ctx);
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
await run(script);
assert.match(get('nav').innerHTML,/aria-current="page">RAV Assist<\/a>/);
assert.match(get('nav').innerHTML,/>Configurações<\/a>$/);
assert.match(get('matches').innerHTML,/<li><a class="clientRow"/);
assert.doesNotMatch(get('matches').innerHTML,/<button/);
assert.match(get('matches').innerHTML,/02\.01\.1980/);
get('findName').value='jose';run('showMatches()');
assert.match(get('matches').innerHTML,/José Exemplo/);
get('findState').value='inactive';run('showMatches()');
assert.match(get('matches').innerHTML,/Nenhum cliente/);
get('findState').value='';
for(const [index,heading] of ['Ficha','Bewerbungsdossier','Candidaturas','Formulário mensal RAV','Áreas para a procura','Pagamento'].entries()){
 run('selectProcess("demo",'+index+')');
 assert.match(get('panel').innerHTML,new RegExp(heading,'i'));
 assert.equal(url.searchParams.get('cliente'),'demo');
 assert.equal(get('officeClient').href,'/escritorio?area=clientes&cliente=demo');
 assert.match(get('ravTabs').innerHTML,new RegExp('data-tab="'+index+'" aria-current="page"'));
}
url.href=origin+'/escritorio/rav?cliente=demo&seccao=candidaturas';
await run('readRoute()');
assert.match(get('panel').innerHTML,/Candidaturas/);
run('selectProcess()');
assert.equal(url.search,'');
assert.equal(get('directory').hidden,false);
assert.equal(get('findName').value,'jose');
console.log('RAV integrado: pesquisa, lista, seis secções, ficha do Escritório e ligações diretas verificados.');

// Resolve only the selected month's employer contacts in this user's private records.
const appA={id:'a',company:'Muster GmbH',sentDate:'2026-11-24',source:'Job-Room',adFile:{id:'ad',name:'Job-Room-ad.json'}};
const entries=new Map(Object.entries({
 'reader/clients/demo':{apps:[appA,{id:'b',company:'MUSTER GMBH',sentDate:'2026-11-25'},
  {id:'c',company:'Sauberlux GmbH',sentDate:'2026-11-24'},{id:'d',company:'Other AG',sentDate:'2026-10-31'}]},
 'reader/office/state.json':{clients:{office:{id:'office',name:'Muster GmbH',street:'Ring 8',town:'Zürich',postcode:'8001',phone:'044 000 00 00'}}},
 'reader/payroll/companies/office/state.json':{company:{contactPerson:'Sandra Beispiel'}},
 'reader/files/ad':{jobContent:{company:{street:'Seestrasse',houseNumber:'10',postalCode:'8002',city:'Zürich'},publicContact:{firstName:'Erika',lastName:'Muster',phone:'044 000 01 02'}}}
}));
const bucket={async get(key){return entries.has(key)?{json:async()=>entries.get(key)}:null}};
const contactsPath='/api/clients/demo/report-contacts?month=2026-11';
const read=(user,path=contactsPath)=>worker.fetch(new Request(origin+path,{headers:{'oai-authenticated-user-id':user}}),{BUCKET:bucket,RAV_EXTRA_LOGIN:'paused'});
const contacts=await (await read('reader')).json();
assert.deepEqual(contacts.a,{address:'Seestrasse 10, 8002 Zürich',contact:'Erika Muster',phone:'044 000 01 02'});
assert.deepEqual(contacts.b,{address:'Ring 8, 8001 Zürich',contact:'Sandra Beispiel',phone:'044 000 00 00'});
assert.equal(contacts.c.address,'Wehntalerstrasse 102, 8057 Zürich');
assert.equal(contacts.c.phone,'044 350 21 13');
assert.equal(contacts.d,undefined);
assert.equal((await read('other')).status,404);
assert.equal((await read('reader',contactsPath+'x')).status,400);
