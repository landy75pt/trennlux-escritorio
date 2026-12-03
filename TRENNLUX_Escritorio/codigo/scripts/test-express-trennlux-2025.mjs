// Regras da Trennlux para 2025 com movimentos FICTÍCIOS (não são dados reais).
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const code=['domain','reader','documents','server'].map(n=>readFileSync('src/express/'+n+'.js','utf8')).join('\n');
const X=vm.runInNewContext(code+';({exNewCompany,exSuggest,exSummary,exGroups,exChange,exCompanySchema,exRefreshRows})',{crypto:webcrypto});
let n=0;
const row=(description,cents,direction='out',date='2025-03-25',file='cs')=>({id:'r'+(++n),description,cents,date,direction,reference:'',file,page:1,order:n});
const company=()=>{const s=X.exNewCompany();s.trennlux=true;X.exCompanySchema(s);
 s.people=[{id:'d',name:'Diogo Miguel Fernandes',ibans:[],pay:[]},{id:'g',name:'Gabriel Teste',ibans:[],pay:[]}];
 const p={id:'a',currency:'CHF',year:2025,rows:[],files:{}};s.projects.a=p;return {s,p}};
const suggest=(s,p,r)=>{Object.assign(r,X.exSuggest(s,r,p));p.rows.push(r);return r};

// Combustível: marcas suíças reconhecidas; lojas e artigos continuam a pedir conferência.
{const {s,p}=company();
 for(const d of ['Debitkarte Zahlung Migrol Service Bern','AVIA Tankstelle Zuerich','Coop Pronto Wil','Agrola Frauenfeld','Shell Diesel']){
  const r=suggest(s,p,row(d,15000));assert.equal(r.soll,'4650',d);assert.equal(r.classificationReview,'',d)}
 assert.notEqual(suggest(s,p,row('migrolino Shop Bern',1500)).soll,'4650');
 assert(suggest(s,p,row('Tankstelle Shopartikel',900)).classificationReview);}

// Funcionários: nome e apelido bastam; salário com valor semelhante ao confirmado passa a automático.
{const {s,p}=company();
 assert.equal(suggest(s,p,row('Zahlung an Diogo Fernandes',410000)).partyScope,'employee');
 const first=suggest(s,p,row('Zahlung an Gabriel Teste',405000,'out','2025-02-25'));
 X.exChange(s,p,{action:'row',row:first.id,soll:'5000',haben:'1020',confirm:true});
 const next=suggest(s,p,row('Zahlung an Gabriel Teste',412050,'out','2025-03-25'));
 assert.equal(next.soll,'5000');assert.equal(next.classificationReview,'');assert.match(next.reason,/semelhante/);
 const far=suggest(s,p,row('Zahlung an Gabriel Teste',900000,'out','2025-04-25'));
 assert(far.classificationReview,'valor muito diferente continua por confirmar');
 assert.equal(suggest(s,p,row('Zahlung an Gabriel Teste',70000)).soll,'','exatamente CHF 700 continua a exigir confirmação');
 assert.equal(suggest(s,p,row('Zahlung an Gabriel Teste',25000)).soll,'5820');}

// DHL: qualquer recebimento DHL / Deutsche Post vai para a função «rendimentos» da empresa.
{const {s,p}=company();
 assert.equal(suggest(s,p,row('Gutschrift DHL Express (Schweiz) AG',1850000,'in')).haben,s.roles.income);
 s.roles.income='6200';
 assert.equal(suggest(s,p,row('Clearing Zahlung Deutsche Post AG',1850000,'in')).haben,'6200');
 assert.equal(suggest(s,p,row('Storno DHL',1850000,'in')).haben,'');}

// Carlos Silva: entradas e saídas privadas vão para a conta corrente do Inhaber, sem pendente.
{const {s,p}=company();
 const inn=suggest(s,p,row('Gutschrift Jose Carlos Goncalves Ferreira da Silva',200000,'in'));
 const out=suggest(s,p,row('Zahlung an Carlos Silva',150000));
 assert.equal(inn.haben,'2260');assert.equal(out.soll,'2260');assert.equal(inn.classificationReview+out.classificationReview,'');
 const sum=X.exSummary(s,p);assert.equal(sum.placed,200000);assert.equal(sum.taken,150000);assert.equal(sum.difference,50000);}

// Helsana: entrada e saída imediata anulam-se na conta de transferência; sem par fica para conferir.
{const {s,p}=company();
 const inn=row('Gutschrift Helsana Versicherungen AG',32000,'in','2025-05-02'),out=row('Zahlung an Carlos Silva',32000,'out','2025-05-03');
 p.rows.push(inn,out);X.exRefreshRows(s,p);
 assert.equal(inn.haben,'1090');assert.equal(out.soll,'1090');assert.equal(inn.classificationReview+out.classificationReview,'');
 const lone=suggest(s,p,row('Gutschrift Helsana',45000,'in','2025-06-01'));assert.equal(lone.haben,'1090');assert(lone.classificationReview);
 const late=suggest(s,p,row('Zahlung an Carlos Silva',45000,'out','2025-07-30'));assert.equal(late.soll,'2260','fora do prazo é um movimento privado normal');}

// Duplicados: linhas iguais do mesmo extrato são movimentos distintos; o mesmo movimento em CS e UBS é suspeito.
{const {s,p}=company();
 const a=row('Debitkarte Shell Diesel',15000,'out','2025-05-02','cs'),b=row('Debitkarte Shell Diesel',15000,'out','2025-05-02','cs');
 assert.equal(X.exGroups({rows:[a,b]}).size,0);
 const cs=row('Zahlung an Gabriel Teste',412050,'out','2025-06-25','cs'),ubs=row('E-Banking Auftrag Gabriel Teste Lohn',412050,'out','2025-06-25','ubs');
 assert.equal(X.exGroups({rows:[cs,ubs]}).size,2);
 const manual={...row('Debitkarte Shell Diesel',15000,'out','2025-05-02','cs'),manual:true};
 assert.equal(X.exGroups({rows:[a,manual]}).size,2,'linha manual repetida é suspeita');}

// Migração: empresas existentes recebem a conta 1090 sem apagar uma conta 1090 com outro significado.
{const old={accounts:{1020:{label:'Banco'}},roles:{bank:'1020'},projects:{},exSchema:2};X.exCompanySchema(old);
 assert.equal(old.roles.transit,'1090');assert.equal(old.accounts['1090'].provisional,true);
 const taken={accounts:{1090:{label:'Transferkonto Bank'}},roles:{},projects:{},exSchema:2};X.exCompanySchema(taken);
 assert.equal(taken.roles.transit,undefined);assert.equal(taken.accounts['1090'].label,'Transferkonto Bank');}

console.log('Trennlux 2025: combustível, funcionários, DHL, Carlos Silva, Helsana, duplicados CS/UBS e migração verificados.');
