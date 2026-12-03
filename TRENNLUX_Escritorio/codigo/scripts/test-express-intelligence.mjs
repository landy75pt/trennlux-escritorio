import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const code=['domain','reader','documents','server'].map(n=>readFileSync('src/express/'+n+'.js','utf8')).join('\n');
const {exNewCompany,exSuggest,exChange,exLinkDocuments,exSupportPage,exLayout,exPublicMerchant,exSummary,exClassifyDocuments}=vm.runInNewContext(code+';({exNewCompany,exSuggest,exChange,exLinkDocuments,exSupportPage,exLayout,exPublicMerchant,exSummary,exClassifyDocuments})',{crypto:webcrypto,payrollIdentifier:id=>/^[a-z0-9-]+$/i.test(id)});
const s=exNewCompany();s.trennlux=true;s.people=[{id:'p',name:'Joana Teste',ibans:['CH9300762011623852957'],pay:[{month:'2026-10',cents:315000}]}];
const p={currency:'CHF',year:2026,rows:[],files:{}};s.projects.a=p;
const row=(description,cents,date='2026-11-15')=>({id:webcrypto.randomUUID(),description,cents,date,direction:'out',reference:'',file:'f',page:1,order:1});
const emp=c=>row('Joana Teste',c);
for(const c of [69999,70000,70001,315000]){
 const r=emp(c),a=exSuggest(s,r,p);
 if(c===69999)assert.equal(a.soll,'5820');
 if(c===70000){assert.equal(a.soll,'');assert(a.classificationReview)}
 if(c===70001)assert.match(a.classificationReview,/histórico/);
 if(c===315000){assert.equal(a.soll,'5000');assert.equal(a.classificationReview,'')}
}
assert.equal(exSuggest(s,row('CH93 0076 2011 6238 5295 7',65000),p).soll,'5820');
assert.equal(exSuggest(s,row('José Carlos Gonçalves Ferreira da Silva Diesel',65000),p).partyScope,'carlos');
assert.equal(exSuggest(s,emp(5000),{currency:'EUR'}).soll,'');
const other=exNewCompany();assert.equal(exSuggest(other,emp(5000),p).soll,'');
s.accounts['8787']={label:'Licenças de cartografia'};
assert.equal(exSuggest(s,row('Licenças de cartografia',9000),p).soll,'8787');
const a=emp(120000),b=emp(5000),future=emp(120000);a.date='2026-10-14';p.rows.push(a,b,future);
exChange(s,p,{action:'row',row:a.id,soll:'5000',haben:'1020',confirm:true});assert.equal(future.soll,'5000');assert.equal(future.classificationReview,'');assert.equal(b.soll,'5820');
const batch=[row('Atlas Systems AG Rechnung 1301',500),row('Atlas Systems AG Rechnung 1302',600)];p.rows.push(...batch);
exChange(s,p,{action:'bulk',rows:batch.map(x=>x.id),direction:'out',account:'8787'});
assert.equal(exSuggest(s,row('Atlas Systems AG Rechnung 1303',900),p).soll,'8787');
const guarded=emp(70000);p.rows.push(guarded);
exChange(s,p,{action:'reclassify'});assert(guarded.classificationReview);assert.equal(batch[0].manual,true);
assert.throws(()=>exChange(s,p,{action:'bulk',direction:'in',rows:[b.id],account:'8787'}));
const second=row('Unrelated shop',500);second.reference='ZZ981';p.rows.push(second);assert(!exSummary(s,p).duplicates.has(second.id));
const move=row('Compra Atelier Studio',9000);move.reference='INV-8835';p.rows.push(move);
const data=exSupportPage(exLayout(['Receipt','Invoice INV-8835','15.11.2026','Licenças de cartografia','Total CHF 90.00'].map((t,i)=>({t,x:0,y:i*20,w:100,h:10}))),2026,false,100);
p.files.doc={id:'doc',kind:'support',count:1,pages:{1:{document:data.document}}};exLinkDocuments(s,p);
assert.equal(move.document.file,'doc');assert.equal(exSuggest(s,move,p).soll,'8787');
p.rows.push({...move,id:'duplicate'});exLinkDocuments(s,p);assert.equal(move.document,undefined);
assert.equal(exPublicMerchant(s,row('Zahlung an Muster Technik GmbH Ref 9934 CH93 0076 2011 6238 5295 7',9000)),'Muster Technik GmbH');
assert.equal(exPublicMerchant(s,row('Carlos Silva',9000)),'');
console.log('Limiares CHF, IBAN, histórico salarial, Carlos Silva, plano aberto, documentos, lotes, duplicados e pesquisa externa verificados.');

const invoice=exSupportPage(exLayout(['Vector Atlas GmbH','Rechnung Nr 9916','15.11.2026','Total CHF 91.00'].map((t,i)=>({t,x:0,y:i*20,w:100,h:10}))),2026,false,100);
assert.equal(invoice.document.ref,'9916');assert.equal(invoice.document.title,'Fatura');assert.equal(invoice.document.party,'Vector Atlas GmbH');
p.files.other={id:'other',kind:'support',count:2,pages:{1:{document:invoice.document},2:{document:{...invoice.document}}}};
exChange(s,p,{action:'documentClass',file:'other',page:1,account:'8787'});assert.equal(p.files.other.pages[2].document.account,'8787');assert.equal(p.files.other.pages[2].document.basis,'Histórico documental confirmado');

s.rules['out|irrelevante']={soll:'8787',haben:'1020'};assert.equal(exSuggest(s,row('Irrelevante',900),p).soll,'');assert(exSuggest(s,row('Tankstelle Shopartikel',900),p).classificationReview);
