const exSeedAccounts = [
 ['1000','Caixa'],['1020','Banco'],['1090','Conta de transferência · movimentos a anular'],['1100','Devedores por serviços e vendas'],['1170','IVA suportado'],
 ['1500','Máquinas e equipamentos'],['1530','Viaturas'],['2000','Credores'],['2200','IVA devido'],
 ['2260','Conta corrente Inhaber'],['2800','Capital'],['3400','Rendimentos de serviços'],
 ['4200','Compras de mercadorias'],['4400','Serviços de terceiros'],['4650','Combustível'],
 ['5000','Salários'],['5820','Reembolsos de despesas ao pessoal'],['5700','Encargos sociais'],['6000','Rendas'],['6100','Manutenção'],
 ['6200','Despesas com viaturas'],['6300','Seguros'],['6500','Despesas administrativas'],['6940','Despesas bancárias']
];
const exRoles={bank:'Banco',cash:'Caixa',owner:'Conta corrente Inhaber',income:'Rendimentos de serviços',debtors:'Devedores',fuel:'Combustível',fees:'Despesas bancárias',salary:'Ordenados',expense:'Reembolsos de despesas ao pessoal',transit:'Movimentos a anular (entrada e saída imediata)'};
const exBaseRoles={bank:'1020',cash:'1000',owner:'2260',income:'3400',debtors:'1100',fuel:'4650',fees:'6940',salary:'5000',expense:'5820',transit:'1090'};
// Swiss fuel station brands. "migrolino" and "avec" are shops only and are not listed.
const exFuelBrands=/\b(migrol(?!ino)|avia|agrola|socar|tamoil|eni|shell|bp|esso|q8|ruedi russel|oel pool|oelpool|coop pronto)\b/;
const exNorm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const exNameKey=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-PT');
const exCode=s=>typeof s==='string'&&/^\d{1,12}$/.test(s);
const exAmount=n=>Number.isSafeInteger(n)&&Math.abs(n)<=99999999999999;
const exValidDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function exNewCompany(){return {accounts:Object.fromEntries(exSeedAccounts.map(([n,label])=>[n,{label,provisional:true}])),roles:{...exBaseRoles},ownerNames:'',rules:{},projects:{}}}
function exRuleKey(r){
 const text=exNorm(r.description).replace(/\b\d{5,}\b/g,'').replace(/\s+/g,' ').trim();
 return text.length>=4?r.direction+'|'+text:'';
}
const exBank=(s,p)=>p?.closedBank||p?.bankAccount||s.roles.bank;
const exOwner=(s,p)=>p?.closedOwner||s.roles.owner;
function exBaseSuggest(s,r,p){
 const result=(soll,haben,reason)=>({soll,haben,reason,classificationReview:''});
 if(!['in','out'].includes(r.direction))return result('','','Confirmar entrada ou saída.');
 const bank=exBank(s,p);
 const t=exNorm(r.description),a=s.roles,incoming=r.direction==='in';
 const pair=(counter,reason)=>incoming?result(bank,counter,reason):result(counter,bank,reason);
 if(/\b(inhaber|aktionar|gesellschafter|apport associe|suprimento|conta corrente socio)\b/.test(t)||s.ownerNames.split(/[,;\n]/).map(exNorm).some(n=>n.length>=3&&(' '+t+' ').includes(' '+n+' ')))return pair(a.owner,'Conta corrente Inhaber');
 if(incoming&&/\b(bareinzahlung|bareinlage kasse|einzahlung kasse|deposito (?:da |de )?caixa|versement especes|cash deposit)\b/.test(t))return pair(a.cash,'Depósito da caixa');
 if(!incoming&&/\b(barbezug|bargeldbezug|bancomat|cash withdrawal|levantamento(?: para caixa)?|retrait especes)\b/.test(t))return pair(a.cash,'Levantamento para caixa');
 if(!incoming&&(/\b(diesel|benzin|tankstelle|combustivel|treibstoff|carburant|fuel)\b/.test(t)||exFuelBrands.test(t)))return pair(a.fuel,'Combustível');
 if(!incoming&&/\b(kontofuhrung|kontogebuhr|bankspesen|frais bancaires|comissao bancaria|bank fees)\b/.test(t))return pair(a.fees,'Despesas bancárias');
 if(incoming&&/\b(rechnung(?:snummer)?|fatura|facture|invoice|debitor)\b/.test(t))return {...pair(a.debtors,'Referência a uma fatura'),classificationReview:'Confirma se a fatura já foi lançada em devedores.'};
 if(incoming&&/\b(dienstleistung|honorar|honoraires|prestation|servico|servicos|service fee)\b/.test(t))return pair(a.income,'Recebimento de serviços');
 return result(incoming?bank:'',incoming?'':bank,'Confirmar contrapartida.');
}
function exGroups(p){
 const index=new Map();
 for(const r of p.rows){if(!r.date||!r.cents)continue;
  const key=[r.date,r.cents,r.direction].join('|');if(!index.has(key))index.set(key,[]);index.get(key).push(r);
 }
 // Two lines of the same statement are distinct bookings, even with the same
 // date, amount and text. The same booking in two statements (re-import, or
 // overlapping Credit Suisse / UBS periods) is suspect even when each bank
 // words the description differently. A manual line is compared by text.
 const matches=new Set(),signature=r=>{const f=exFeatures(r);return f.ref?'ref/'+f.ref:f.name?'name/'+f.name:'text/'+f.text};
 for(const rows of index.values()){
  if(rows.length<2)continue;
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
   const a=rows[i],b=rows[j];
   if(a.file!==b.file||(a.manual||b.manual)&&signature(a)===signature(b)){matches.add(a.id);matches.add(b.id)}
  }
 }
 return matches;
}
function exPending(s,r,duplicates,p){
 if(r.excluded)return '';
 if(duplicates.has(r.id)&&!r.keep)return 'Possível duplicado';
 if(!exValidDate(r.date)||!exAmount(r.cents)||r.cents<=0||!['in','out'].includes(r.direction)||!r.description.trim())return 'Conferir dados do movimento';
 if(r.review||r.classificationReview)return r.review||r.classificationReview;
 if(!s.accounts[r.soll]||!s.accounts[r.haben]||r.soll===r.haben)return 'Confirmar Soll e Haben';
 if((r.direction==='in'?r.soll:r.haben)!==exBank(s,p))return 'Conferir o lado da conta bancária.';
 return '';
}
function exSummary(s,p){
 const duplicates=exGroups(p),groups=new Map(),provisional=new Set();
 let automatic=0,confirmed=0;
 let incoming=0,outgoing=0,placed=0,taken=0,pending=0,excluded=0;
 for(const r of p.rows){
  if(r.excluded){excluded++;continue}
  if(r.direction==='in')incoming+=r.cents||0;
  if(r.direction==='out')outgoing+=r.cents||0;
  if(exPending(s,r,duplicates,p)){pending++;continue}
  if(r.manual)confirmed++;else automatic++;
  if(r.soll===exBank(s,p)&&r.haben===exOwner(s,p))placed+=r.cents;
  if(r.haben===exBank(s,p)&&r.soll===exOwner(s,p))taken+=r.cents;
  const key=r.soll+'/'+r.haben,g=groups.get(key)||{soll:r.soll,haben:r.haben,count:0,total:0};
  g.count++;g.total+=r.cents;groups.set(key,g);
  for(const n of [r.soll,r.haben])if(s.accounts[n].provisional)provisional.add(n);
 }
 const calculated=p.opening==null?null:p.opening+incoming-outgoing;
 const diff=calculated==null||p.closing==null?null:calculated-p.closing;
 const files=Object.values(p.files),pages=files.flatMap(f=>Object.values(f.pages));
 const unread=files.filter(f=>!f.count||Object.keys(f.pages).length!==f.count).length;
 const pageIssues=pages.filter(pg=>pg.issue&&!pg.checked).length;
 const issues=[];
 if(!files.some(f=>f.kind!=='support'))issues.push('Anexa pelo menos um extrato bancário.');
 if(unread)issues.push('Há extratos com páginas por ler.');
 if(pageIssues)issues.push(pageIssues+' página(s) por conferir.');
 if(!p.rows.some(r=>!r.excluded)&&!p.emptyConfirmed)issues.push('Confirma se o extrato não tem movimentos.');
 if(pending)issues.push(pending+' movimento(s) por confirmar.');
 if(diff===null)issues.push('Indica os saldos inicial e final do extrato.');
 else if(diff!==0)issues.push('O saldo calculado difere do saldo do extrato.');
 const docs=pages.map(pg=>pg.document).filter(Boolean);
 return {documentPages:docs.length,unlinked:docs.filter(d=>!d.row).length,analyzed:p.rows.length,automatic,confirmed,duplicateCount:duplicates.size,errors:Object.values(p.job?.failures||{}).length,incoming,outgoing,placed,taken,difference:placed-taken,calculated,diff,pending,excluded,unread,pageIssues,issues,duplicates,provisional:[...provisional].sort(),groups:[...groups.values()].sort((a,b)=>a.soll.localeCompare(b.soll)||a.haben.localeCompare(b.haben))};
}
function exStatus(s,p){
 if(p.archived)return 'arquivado';
 if(p.closed)return p.closed;
 if(!p.started)return 'novo';
 if(p.job?.state==='error')return 'erro de leitura';
 if(p.job?.state==='queued')return 'em fila';
 if(p.job?.state==='running')return 'em análise';
 const sum=exSummary(s,p);
 if(sum.unread)return 'em análise';
 return sum.issues.length?'por confirmar':'pronto';
}
function exSortRows(rows){return [...rows].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.file.localeCompare(b.file)||a.page-b.page||a.order-b.order)}

const exHistoryCache=new WeakMap();
const exContains=(text,name)=>name.length>2&&(' '+text+' ').includes(' '+name+' ');
function exIbans(raw){
 const sizes={CH:21,LI:21,DE:22,AT:20,FR:27,PT:25,ES:24,IT:27,NL:18,GB:22,BE:16,LU:20,PL:28};
 const out=new Set(),text=String(raw||'').toUpperCase();
 for(const m of text.matchAll(/\b([A-Z]{2})\d{2}/g)){
  const size=sizes[m[1]];if(!size)continue;
  const value=text.slice(m.index).replace(/\s/g,'').slice(0,size);
  if(value.length!==size||!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(value))continue;
  let mod=0;
  for(const c of value.slice(4)+value.slice(0,4))for(const digit of /[A-Z]/.test(c)?String(c.charCodeAt(0)-55):c)mod=(mod*10+Number(digit))%97;
  if(mod===1)out.add(value);
 }
 return [...out];
}
function exFeatures(r){
 const raw=[r.description,r.reference].filter(Boolean).join(' '),text=exNorm(r.description);
 const clean=text.replace(/\b(?:ref|referenz|reference|referencia|rechnung|invoice|fatura|nr)\s+[a-z]*\d[\w-]*/g,' ')
  .replace(/\b(?:zahlung|pagamento|transferencia|transfer|uberweisung|gutschrift|debit|credit|ebanking|e banking|chf|ag|gmbh|sa|ltd)\b/g,' ')
  .replace(/\b\w*\d\w*\b/g,' ').replace(/\s+/g,' ').trim();
 return {text,ibans:exIbans(raw),name:clean.length>=5?clean:'',ref:exNorm(r.reference)};
}
function exHistory(s){
 if(exHistoryCache.has(s))return exHistoryCache.get(s);
 const index=new Map();
 for(const p of Object.values(s.projects||{}))for(const r of p.rows){
  if(r.excluded||!r.manual||r.reason!=='Confirmado manualmente'||r.review||r.classificationReview)continue;
  const account=r.direction==='out'?r.soll:r.haben;if(!s.accounts[account])continue;
  const f=exFeatures(r),person=s.trennlux?exParty(s,r).matches:[],keys=[...(person.length===1?['employee/'+person[0].id]:[]),...f.ibans.map(i=>'iban/'+i),f.name&&'name/'+f.name,f.ref.length>=5&&'ref/'+f.ref].filter(Boolean);
  for(const k of keys){
   const key=r.direction+'/'+k,list=index.get(key)||[];list.push({account,date:r.date,cents:r.cents,id:r.id,name:f.name,currency:p.currency});index.set(key,list);
  }
 }
 exHistoryCache.set(s,index);return index;
}
function exParty(s,r){
 const f=exFeatures(r),employees=s.people||[];
 const matches=employees.filter(e=>{
  const n=exNorm(e.name),parts=n.split(' ');
  const meaningful=parts.filter(v=>v.length>=3&&!['dos','das'].includes(v));
  const words=new Set(f.text.split(' '));
  const complete=meaningful.length>=3&&meaningful.every(v=>words.has(v));
  // Banks often print only the first and last name ("Diogo Fernandes" for "Diogo Miguel Fernandes").
  const firstLast=meaningful.length>=3&&words.has(meaningful[0])&&words.has(meaningful.at(-1));
  return complete||firstLast||(parts.length>=2&&(exContains(f.text,n)||exContains(f.text,[...parts].reverse().join(' '))))||e.ibans?.some(i=>f.ibans.includes(i));
 });
 const carlos=(s.trennlux&&/\b(?:jose carlos goncalves ferreira da s|goncalves ferreira da silva)\b/.test(f.text))||exContains(f.text,'carlos silva')||(/\bcarlos\b/.test(f.text)&&/\bsilva\b/.test(f.text)&&/\b(?:goncalves|ferreira|jose)\b/.test(f.text))||matches.some(e=>/\bcarlos\b/.test(exNorm(e.name))&&/\bsilva\b/.test(exNorm(e.name)));
 return {f,matches,carlos};
}
function exHistoryHits(s,r,f){
 const index=exHistory(s),get=k=>(index.get(r.direction+'/'+k)||[]).filter(h=>h.id!==r.id);
 const byName=f.name?get('name/'+f.name):[],byIban=f.ibans.flatMap(i=>get('iban/'+i)),byRef=f.ref.length>=5?get('ref/'+f.ref).filter(h=>h.cents===r.cents):[];
 return {byName,byIban,byRef};
}
function exSuggest(s,r,p){
 const bank=exBank(s,p),out=r.direction==='out';
 const put=(n,reason,review='',scope='')=>({soll:out?n:bank,haben:out?bank:n,reason,classificationReview:review,partyScope:scope});
 if(!['in','out'].includes(r.direction))return {...exBaseSuggest(s,r,p),partyScope:exParty(s,r).carlos?'carlos':''};
 const {f,matches,carlos}=exParty(s,r);
 if(!carlos&&s.trennlux&&p?.currency==='CHF'&&r.registerMatch&&r.registerMatch.key===exRegisterKey(r)){
  const {role,source}=r.registerMatch;
  const account=role==='parking'?Object.keys(s.accounts).find(k=>exNorm(s.accounts[k].label)==='despesas com viaturas'):s.roles[role];
  if(account&&s.accounts[account]&&(role!=='expense'||out&&r.cents<70000))return put(account,'Conferência bancária de 2025 · '+source, '',role==='expense'?'employee':'');
 }
 const helsana=s.trennlux?exHelsanaPair(s,r,p):null;
 if(helsana){
  const transit=s.roles.transit;
  if(!transit||!s.accounts[transit])return put('',helsana.reason,'Escolhe a conta de movimentos a anular em «Configurar classificação».');
  return put(transit,helsana.reason,helsana.review,carlos?'carlos':'');
 }
 // Private transfers of the owner go both ways; they are booked on the owner's
 // current account so that the year-end balance shows what is owed.
 if(carlos){
  const owner=s.roles.owner;
  if(!owner||!s.accounts[owner])return put('','Carlos Silva','Escolhe a conta corrente do Inhaber em «Configurar classificação».','carlos');
  return put(owner,'Conta corrente Inhaber · Carlos Silva','','carlos');
 }
 const {byName,byIban,byRef}=exHistoryHits(s,r,f);
 if(out&&s.trennlux&&matches.length){
  const e=matches[0],a=s.roles;
  if(matches.length!==1||p?.currency!=='CHF'||!r.cents)return put('','Funcionário','Conferir funcionário, moeda e montante.','employee');
  if(r.cents===70000)return put('','Funcionário','Exatamente CHF 700.00 · confirmação obrigatória.','employee');
  if(r.cents<70000)return put(a.expense||'','Despesa de funcionário inferior a CHF 700',a.expense?'':'Seleciona a conta de reembolso de despesas.','employee');
  const month=r.date?.slice(0,7),prev=exValidDate(r.date)?new Date(Date.UTC(+r.date.slice(0,4),+r.date.slice(5,7)-2,1)).toISOString().slice(0,7):'';
  const payroll=e.pay?.some(v=>[month,prev].includes(v.month)&&v.cents===r.cents);
  const personHistory=exHistory(s).get('out/employee/'+e.id)||[];
  const history=[...personHistory,...byName,...byIban,...byRef].filter(h=>h.currency==='CHF'&&h.cents===r.cents&&h.date<r.date&&h.cents>70000);
  const past=new Set(history.map(h=>h.account)),expense=/\b(spesen|reembolso|frais|auslagen|despesas)\b/.test(f.text);
  if(!expense&&a.salary&&(payroll||past.size===1&&past.has(a.salary)))return put(a.salary,payroll?'Ordenado · coincide com o líquido da folha validada':'Ordenado · mesmo valor e funcionário no histórico confirmado','','employee');
  // Net wages change from month to month (hours, deductions). A confirmed wage of
  // the same employee within 20 % is enough, provided that employee's confirmed
  // history above CHF 700 contains only wages.
  const similar=personHistory.filter(h=>h.currency==='CHF'&&h.id!==r.id&&h.cents>70000&&Math.abs(h.cents-r.cents)<=h.cents*.2);
  const similarAccounts=new Set(personHistory.filter(h=>h.currency==='CHF'&&h.cents>70000).map(h=>h.account));
  if(!expense&&a.salary&&similar.length&&similarAccounts.size===1&&similarAccounts.has(a.salary))return put(a.salary,'Ordenado · mesmo funcionário e valor semelhante no histórico confirmado','','employee');
  if(expense&&past.size===1&&past.has(a.expense))return put(a.expense,'Reembolso · descrição e histórico confirmado','','employee');
  return put(a.salary||'','Possível ordenado','Acima de CHF 700 · confirmar com o histórico salarial.','employee');
 }
 const hits=[...byName,...byRef,...byIban],choices=new Set(hits.map(h=>h.account));
 if(choices.size>1)return put('','Histórico divergente','Há contas diferentes confirmadas para esta contraparte.');
 if(choices.size===1&&(byName.length||byRef.length||new Set(byIban.map(h=>h.id)).size>=2))return put([...choices][0],'Histórico confirmado · '+(byName.length?'descrição semelhante':byRef.length?'referência e valor':'IBAN recorrente'));
 if(s.trennlux&&!out&&/\b(?:dhl|deutsche post)\b/.test(f.text)&&!/\b(storno|retour|refund|ruckzahlung)\b/.test(f.text))return put(s.roles.income,'Recebimento do cliente DHL / Deutsche Post');
 const combined=[r.description,r.document?.text].filter(Boolean).join(' ');
 const base=exBaseSuggest(s,{...r,description:combined},p);
 if(base.reason==='Combustível'){
  const detail=exNorm(combined);
  if(!/\b(diesel|benzin|combustivel|treibstoff|carburant|fuel|bleifrei|sans plomb)\b/.test(detail)&&!exFuelBrands.test(detail)||/\b(shopartikel|lebensmittel|tabakwaren|lavagem|waschanlage|lavage)\b/.test(detail))
   return {...base,partyScope:'',classificationReview:'Posto de abastecimento · conferir os artigos no talão.'};
 }
 if(base.soll&&base.haben)return {...base,partyScope:''};
 const text=exNorm(combined),accounts=Object.entries(s.accounts);
 const hints=[
  [/\b(parkplatz|parkgebuhr|parkgebuhren|parking fee)\b/,/^(despesas com viaturas|fahrzeugaufwand|parkgebuhren)$/],
  [/\b(buromiete|mietzins|renda das instalacoes|loyer commercial)\b/,/^(rendas|mietaufwand|raumaufwand|loyers)$/],
  [/\b(sozialversicherungsbeitrage|ahv beitrag|cotisations sociales|contribuicoes sociais)\b/,/^(encargos sociais|sozialversicherungsaufwand|charges sociales)$/],
  [/\b(haftpflichtpramie|versicherungspramie|prime d assurance|premio de seguro|haftpflicht|versicherung|versicherungen|motorfahrzeugversicherung)\b/,/^(seguros|versicherungen|assurances)$/]
 ];
 const eligible=accounts.filter(([n,a])=>n!==bank&&n!==s.roles.cash&&n!==s.roles.owner&&
   ((exNorm(a.label).length>=5&&exContains(text,exNorm(a.label)))||hints.some(([pattern,label])=>pattern.test(text)&&label.test(exNorm(a.label)))));
 if(eligible.length===1&&out)return put(eligible[0][0],'Designação identificada no plano de contas da empresa');
 return {...base,partyScope:''};
}
// Helsana sometimes pays the owner's private money into the company account and
// the owner takes it out at once. Both legs go to the transit account, so they
// cancel each other. A leg without its unique counterpart stays for review.
const exDay=d=>exValidDate(d)?Date.parse(d)/86400000:NaN;
function exHelsanaPair(s,r,p){
 if(!['in','out'].includes(r.direction)||!r.cents||!exValidDate(r.date))return null;
 const rows=(p?.rows||[]).filter(x=>!x.excluded&&x.cents===r.cents&&exValidDate(x.date));
 const isIn=x=>x.direction==='in'&&/\bhelsana\b/.test(exNorm(x.description));
 const window=(a,b)=>exDay(b.date)-exDay(a.date)>=0&&exDay(b.date)-exDay(a.date)<=10;
 const outsFor=i=>rows.filter(x=>x.direction==='out'&&window(i,x));
 if(isIn(r)){
  const outs=outsFor(r);
  return outs.length===1?{reason:'Helsana · entrada anulada pela saída de '+outs[0].date,review:''}
   :{reason:'Helsana · entrada a anular',review:outs.length?'Helsana · há várias saídas possíveis com o mesmo valor.':'Helsana · falta a saída correspondente (até 10 dias).'};
 }
 if(r.direction!=='out')return null;
 const ins=rows.filter(x=>isIn(x)&&window(x,r));
 if(ins.length!==1||outsFor(ins[0]).length!==1)return null;
 return {reason:'Helsana · saída que anula a entrada de '+ins[0].date,review:''};
}
function exRefreshRows(s,p){
 for(const r of p.rows)if(!r.manual&&!r.excluded)Object.assign(r,exSuggest(s,r,p));
}
