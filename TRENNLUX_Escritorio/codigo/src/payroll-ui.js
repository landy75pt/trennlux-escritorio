// The office directory owns identities. Payroll keeps only the company-specific fields.
const pay = {companyId:'',lastOpenedCompanyId:'',companyIds:[],inactiveCompanyIds:[],directoryStatus:'active',directoryExpanded:false,state:null,rev:'',area:'empresa',tab:'dados',employeeId:'',month:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit'}).format(new Date()),query:'',span:'month',costs:null,source:null};
const payOptions=items=>items.map(x=>[String(x),String(x)]);
const payButton=(text,a,id='',primary=false)=>btn(text,'pay-'+a,id,primary);
const payEmployee=()=>pay.state?.employees?.[pay.employeeId];
const payConfig=()=>pay.state?.years?.[pay.month.slice(0,4)]||{};
const payRuns=()=>pay.state?.runs?.[pay.employeeId+'@'+pay.month]||[];
const payNewest=()=>payRuns().at(-1);
const payPath=()=>'/escritorio/payroll/'+encodeURIComponent(pay.companyId);
const payChf=(k,t,cents,required=false)=>field(k,t,cents==null?'':(cents/100).toFixed(2),'number','min="0" step=".01"'+(required?' required':''));
const payCents=v=>v===''||v==null?undefined:Math.round(Number(v)*100);
const payInt=(k,t,val,min,max)=>field(k,t,val??'','number','min="'+min+'" max="'+max+'" step="1"');
const payPct=(k,t,val)=>field(k,t,val??'','number','min="0" max="100" step=".0001"');
const payToggle=(k,t,v)=>select(k,t,[['','Selecionar'],['1','Sim'],['0','Não']],v==null?'':v?'1':'0');
const payLabels={draft:'Entwurf',validated:'Validiert',superseded:'Ersetzt',requiresReview:'Überprüfung erforderlich'};
function payTable(headers,rows,empty='Sem registos.'){
 return rows.length?'<div class="pay-table"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="muted">'+esc(empty)+'</p>';
}
function payTabs(items,key,action){return '<div class="actions pay-tabs">'+items.map(([id,t])=>'<button type="button" class="'+(id===key?'sel':'')+'" aria-pressed="'+(id===key)+'" data-act="pay-'+esc(action)+'" data-id="'+esc(id)+'">'+esc(t)+'</button>').join('')+'</div>'}
function payEmbedded(){return Boolean(document.body?.classList?.contains?.('taskio-payroll')||new URLSearchParams(location.search).has('taskio'))}
function payCloseMenu(){ $('side').classList.remove('menu-open');$('menuToggle').setAttribute('aria-expanded','false') }
const payCompanySections=[['dados','Dados da empresa'],['arquivo','Documentos'],['seguros','Seguros e contribuições'],['config','Configurações salariais']];
const payEmployeeSections=[['pessoa','Ficha do funcionário'],['processar','Processamento mensal'],['baixas','Doença e acidente'],['anexos','Anexos'],['historico','Histórico']];
const payDirectoryLabels={active:'Empresas activas',inactive:'Empresas inactivas'};
function payDirectoryCompanies(status){
 const ids=new Set(pay.companyIds),inactive=new Set(pay.inactiveCompanyIds);
 return clients().filter(c=>ids.has(c.id)&&inactive.has(c.id)===(status==='inactive'));
}
function payDirectoryMenu(){
 return '<div class="company-nav-section">'+Object.entries(payDirectoryLabels).map(([status,label])=>{
  const current=status===pay.directoryStatus?' class="sel" aria-current="page"':'';
  const expanded=status===pay.directoryStatus&&pay.directoryExpanded;
  const groupId='pay-nav-'+status;
  const toggle='<button type="button" data-act="pay-list" data-id="'+status+'" aria-expanded="'+expanded+'" aria-controls="'+groupId+'"'+current+'>'+label+'</button>';
  const entries=expanded?payDirectoryCompanies(status).map(c=>{
   const currentCompany=c.id===pay.lastOpenedCompanyId?' aria-current="true"':'';
   return '<button type="button" data-act="pay-open" data-id="'+esc(c.id)+'"'+currentCompany+'>'+esc(c.name)+'</button>';
  }).join(''):'';
  return toggle+'<div id="'+groupId+'" class="company-nav-section" role="group" aria-label="'+label+'"'+(expanded?'':' hidden')+'>'+(expanded?(entries||'<small>Sem '+label.toLocaleLowerCase('pt-PT')+'.</small>'):'')+'</div>';
 }).join('')+'</div>';
}
function paySidebar(){
 if(screen!=='Contabilidade'||!pay.companyId||!pay.state||payEmbedded())return '';
 const item=(label,key,selected=false)=>'<button type="button" class="'+(selected?'sel':'')+'"'+(selected?' aria-current="page"':'')+' data-act="pay-nav" data-id="'+esc(key)+'">'+esc(label)+'</button>';
 const employee=pay.area==='ordenados'?payEmployee():null;
 const directoryStatus=pay.state.company.active===false?'inactive':'active';
 let menu='<button type="button" class="company-nav-back" data-act="tab" data-id="Início">← Menu principal</button><button type="button" class="company-nav-back" data-act="pay-list" data-id="'+directoryStatus+'">← '+payDirectoryLabels[directoryStatus]+'</button><div class="company-nav-label" aria-current="true"><small>Empresa</small><strong>'+esc(payCompany().name)+'</strong></div>';
 const companyItem=([key,label])=>item(label,key,pay.area==='empresa'&&pay.tab===key);
 menu+=payCompanySections.filter(([key])=>key!=='config').map(companyItem).join('');
 menu+=item('Ordenados','ordenados',pay.area==='ordenados'&&!employee);
 if(employee){
  const sections=employee.archiveOnly?payEmployeeSections.slice(0,2):payEmployeeSections;
  menu+='<div class="company-nav-section"><small>'+esc(employee.name)+'</small>'+sections.map(([key,label])=>item(label,'employee:'+key,pay.tab===key)).join('')+'</div>';
 }
 return menu+item('Custos com o Pessoal','custos',pay.area==='custos')+item('Contabilidade Express','express')+companyItem(payCompanySections.find(([key])=>key==='config'));
}
async function payRequest(url,options={}){
 const r=await fetch(url,{cache:'no-store',...options});let d;try{d=await r.json()}catch{throw Error('Não foi possível ler os dados de ordenados.')}
 if(!r.ok){const error=Error(d.error||'Não foi possível concluir a operação.');error.status=r.status;throw error}
 if(d.state?.logos){
  for(const versions of Object.values(d.state.runs))for(const v of versions){
   if(v.company.logoId)v.company.logo=d.state.logos[v.company.logoId]||'';
  }
 }
 return d;
}
async function payOpen(id,area='empresa'){
 const d=await payRequest('/escritorio/payroll/'+encodeURIComponent(id));
 Object.assign(pay,{companyId:id,lastOpenedCompanyId:id,taskioLinked:d.taskioLinked===true,rev:d.rev,state:d.state,area,tab:'dados',employeeId:'',costs:null,source:null});screen='Contabilidade';payCloseMenu();render();
}
async function payWrite(action,values={}){
 const companyId=pay.companyId;
 let d;
 try{d=await payRequest(payPath(),{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({...values,action,rev:pay.rev})})}
 catch(error){if(error.status===409&&pay.companyId===companyId){const fresh=await payRequest(payPath());Object.assign(pay,{state:fresh.state,rev:fresh.rev});render()}throw error}
 if(pay.companyId!==companyId)return;
 Object.assign(pay,{state:d.state,rev:d.rev,costs:null});render();
}
function payCompany(){return {...pay.state.company,...client(pay.companyId)}}
function payUsesTaskio(){
 return pay.taskioLinked || /^sauberlux(?:\s+gmbh)?$/i.test((payCompany().name||'').trim());
}
function payPortrait(company){
 const name=company.name||'Empresa';
 const initials=name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
 return company.logo?'<img alt="Logótipo" title="'+esc(name)+'" src="'+esc(company.logo)+'">':'<span title="'+esc(name)+'">'+esc(initials)+'</span>';
}
function payDirectory(){
 return '<div class="row"><h1>'+payDirectoryLabels[pay.directoryStatus]+'</h1></div><section><label>Pesquisar empresa<input type="search" id="pay-filter" value="'+esc(pay.query)+'"></label><div id="pay-companies">'+payCompanyList()+'</div></section>';
}
function payExpressLink(id){return '<a class="btn primary" href="/escritorio/express/'+encodeURIComponent(id)+'">Contabilidade Express</a>'}
function payCompanyList(){
 const query=pay.query.trim().toLocaleLowerCase('pt-PT');
 const items=payDirectoryCompanies(pay.directoryStatus).filter(c=>c.name.toLocaleLowerCase('pt-PT').includes(query));
 const empty=query?'Sem empresas correspondentes.':'Sem '+payDirectoryLabels[pay.directoryStatus].toLocaleLowerCase('pt-PT')+'.';
 return items.map(c=>'<div class="item row"><div><b>'+esc(c.name)+'</b><div class="minor muted">'+esc([c.street,c.postcode,c.town].filter(Boolean).join(' · '))+'</div></div>'+'<div class="actions">'+payExpressLink(c.id)+payButton('Abrir','open',c.id)+'</div></div>').join('')||'<p class="muted">'+empty+'</p>';
}
function payPicker(){return '<div class="actions pay-toolbar"><label>Período<input type="month" id="pay-month" required value="'+esc(pay.month)+'"></label></div>'}
function payCompanyDetails(c,embedded){
 const table=payTable(['Campo','Dados'],[
  ['Morada',esc([c.street,c.postcode,c.town].filter(Boolean).join(', '))],
  ['IBAN',esc(c.iban)],['UID',esc(c.uid)],
  ['Contacto',esc([c.phone,c.email].filter(Boolean).join(' · '))],
  ['Responsável',esc(c.contactPerson)]
 ]);
 const edit=payButton('Editar ficha','company');
 const contactActions=payButton('Editar contacto de cliente','identity')+(payUsesTaskio()?payButton('Ligar Taskio','link-taskio'):'');
 const title='<h2>Dados da empresa</h2>';
 if(embedded)return '<section><div class="row">'+title+edit+'</div>'+table+'<div class="actions">'+contactActions+'</div></section>';
 const brand='<div class="pay-details-brand">'+payPortrait(c)+(c.logo?'':payButton('Adicionar logótipo','company'))+'</div>';
 return '<section class="pay-company-details">'+title+'<div class="pay-express-action">'+payExpressLink(pay.companyId)+'</div>'+brand+table+'<div class="actions">'+edit+contactActions+'</div></section>';
}
function payView(){
 if(!pay.companyId||!pay.state)return payDirectory();
 const c=payCompany();
 const logo=c.logo?'<img alt="Logótipo" src="'+esc(c.logo)+'">':'';
 const embedded=payEmbedded();
 const head=(embedded?payButton('Empresas','list'):'')+'<div class="pay-company-heading">'+(embedded&&logo?'<h1 aria-label="'+esc(c.name)+'">'+logo+'</h1>':'<h1>'+esc(c.name)+'</h1>')+'</div>'+(embedded?'<div class="actions pay-tabs"><button disabled>Contabilidade</button>'+payButton('Ficha da empresa','area','empresa',pay.area==='empresa')+payButton('Ordenados','area','ordenados',pay.area==='ordenados')+payButton('Custos com o Pessoal','area','custos',pay.area==='custos')+'</div>':'');
 if(pay.area==='custos')return head+payCosts();
 if(pay.area==='ordenados'&&/^sauberlux(?:\s|$)/i.test(c.name.trim()))return head+'<section><h2>Ordenados da Sauberlux</h2><a class="btn" href="https://taskio-wdw0.onrender.com/?view=salarios">Abrir ordenados no Taskio</a></section>';
 if(pay.area==='ordenados')return head+payStaff();
 const tabs=embedded?payTabs([['dados','Dados da empresa'],['arquivo','Documentos'],['seguros','Versicherungen und Beiträge'],['config','Lohneinstellungen']],pay.tab,'tab'):'';
 if(pay.tab==='arquivo')return head+tabs+'<section><h2>Documentos da empresa</h2>'+docs((state.documents||[]).filter(d=>d.client===pay.companyId))+'</section>';
 if(pay.tab==='dados')return head+tabs+payCompanyDetails(c,embedded)+'<details><summary>Registo de alterações</summary>'+payTable(['Data','Operação','Funcionário'],(pay.state.audit||[]).slice(-100).reverse().map(a=>[esc(date(a.at)),esc(({company:'Ficha da empresa',employee:'Ficha do funcionário',history:'Histórico salarial',case:'Baixa',calculate:'Cálculo',validate:'Validação',year:'Configuração anual',payment:'Pagamento',attachment:'Anexo',taxTable:'Tabela ESTV',certificateClose:'Fecho anual'})[a.action]||a.action),esc(pay.state.employees?.[a.employeeId]?.name)]))+'</details>';
 const cf=payConfig(),year=pay.month.slice(0,4);
 if(pay.tab==='seguros')return head+tabs+payPicker()+'<section><div class="row"><h2>Versicherungen und Beiträge · '+esc(year)+'</h2>'+payButton('Configurar taxas','rates')+'</div>'+payTable(['Beitrag','Arbeitnehmer','Arbeitgeber'],Object.entries(cf.rates||{}).filter(([key])=>key!=='others').map(([k,r])=>[esc(k),esc(r.employee==null?'—':r.employee+' %'),esc(r.employer==null?'—':r.employer+' %')]))+payButton('Importar tabela ESTV','tax')+payButton('Outras contribuições','others')+payButton('Registar pagamento de contribuição','payment')+Object.entries(pay.state.taxTables||{}).map(([key])=>'<p>'+esc(key)+'</p>').join('')+'</section>';
 return head+tabs+payPicker()+'<section><div class="row"><h2>Lohneinstellungen · '+esc(year)+'</h2>'+payButton('Editar configuração','settings')+'</div>'+payTable(['Einstellung','Wert'],[['Monatslöhne',esc(cf.salaryCount??'—')],['Ferientage',esc(cf.vacationDays??'—')],['Feiertage',esc(cf.holidays||'—')],['Schrift',esc([cf.font,cf.size].filter(Boolean).join(' · ')||'—')]])+'</section>';
}
function payStaff(){
 const employees=Object.values(pay.state.employees||{}).sort((a,b)=>numericOrder.compare(a.name,b.name));
 const e=payEmployee();
 if(!e){
  const manual=!payUsesTaskio();
  const rows=employees.map(person=>{
   const latest=pay.state.runs?.[person.id+'@'+pay.month]?.at(-1);
   const action=manual?payButton(latest?'Editar folha':'Fazer folha','monthly',person.id,true):'';
   return [esc(person.name),person.archiveOnly?'Personalarchiv':person.active===false?'Inaktiv':'Aktiv',esc(({monthly:'Monatslohn',hourly:'Stundenlohn'})[person.salaryType]||''),action+payButton('Abrir ficha','person',person.id)];
  });
  return '<section><div class="row"><h2>Funcionários</h2>'+payButton('Importar fichas do arquivo','archive-roster')+(manual?'':payButton('Importar equipa do Taskio','roster-taskio'))+payButton('Adicionar funcionário','employee','',true)+'</div>'+(manual?payPicker():'')+payTable(['Name','Status','Lohnart',''],rows)+'</section>';
 }
 const sources=new Set(e.archiveDocuments||[]);
 const originals=(state.documents||[]).filter(d=>d.client===pay.companyId&&sources.has(d.id));
 const archive=originals.length?'<section><h2>Personalunterlagen · '+originals.length+'</h2>'+docs(originals)+'</section>':'';
 const back=payEmbedded()?payButton('Funcionários','area','ordenados'):'';
 if(e.archiveOnly && pay.tab==='processar')return back+'<h2>'+esc(e.name)+'</h2>'+payProcessing();
 if(e.archiveOnly)return back+'<h2>'+esc(e.name)+'</h2>'+payTable(['Personalien','Angaben'],[['Status','Personalarchiv'],['Geburtsdatum',esc(e.birthDate)],['Adresse',esc(e.address)]])+payButton('Completar contrato','employee',e.id)+archive;
 const tabs=payEmbedded()?payTabs([['pessoa','Ficha'],['processar','Processamento mensal'],['baixas','Doença e acidente'],['anexos','Anexos'],['historico','Histórico']],pay.tab,'tab'):'';
 const header=back+'<div class="row"><h2>'+esc(e.name)+'</h2>'+payButton('Editar funcionário','employee',e.id)+'</div>'+tabs;
 if(pay.tab==='baixas'){
 const cases=Object.values(pay.state.cases||{}).filter(c=>c.employeeId===e.id);
 return header+'<section><div class="row"><h2>Arbeitsunfähigkeit</h2>'+payButton('Registar baixa','case')+'</div>'+payTable(['Art','Beginn','Ende','Arbeitsunfähigkeit',''],cases.map(c=>[esc(c.type),esc(c.start),esc(c.end||'offen'),esc(c.incapacity)+' %',payButton('Abrir','case',c.id)+payButton('Lohnjournal · 12 Monate','journal-case',c.id)+payButton('Taggeldnachweis','support-case',c.id)]))+'</section>';
 }
 if(pay.tab==='anexos'){
 const attachments=(pay.state.attachments||[]).filter(d=>d.employeeId===e.id).map(d=>({...d,attachment:true}));
 return header+'<section><div class="row"><h2>Personalunterlagen</h2>'+payButton('Anexar documento','attachment')+'</div>'+docs([...attachments,...originals])+'</section>';
 }
 if(pay.tab==='historico')return header+payHistory(e);
 if(pay.tab==='processar')return header+payProcessing();
 const currentCase=Object.values(pay.state.cases||{}).filter(c=>c.employeeId===e.id&&c.start<=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'})&&(!c.end||c.end>=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'}))).sort((a,b)=>b.start.localeCompare(a.start))[0];
 return header+'<section>'+payTable(['Personalien','Angaben'],[['Status',e.archiveOnly?'Personalarchiv':e.active===false?'Inaktiv':'Aktiv'],['Arbeitsstatus',esc(currentCase?.type||'Reguläre Arbeit')],['Adresse',esc(e.address)],['Geburtsdatum',esc(e.birthDate)],['AHV-Nr.',esc(e.ahv)],['Eintritt',esc(e.startDate)],['Austritt',esc(e.endDate)],['Lohnart',e.salaryType==='monthly'?'Monatslohn':'Stundenlohn'],['Betrag',e.salaryType==='monthly'?money(e.monthlySalaryCents||0):money(e.hourlyRateCents||0)],['Quellensteuertarif',esc([e.taxCanton,e.taxCode].filter(Boolean).join(' · '))]])+'</section>';
}
function payHistory(e){
 const versions=Object.values(pay.state.runs||{}).flat().filter(v=>v.employeeId===e.id).sort((a,b)=>b.month.localeCompare(a.month)||b.version-a.version);
 return '<section><div class="row"><h2>Lohnhistorie</h2>'+payButton('Registar bruto histórico','history')+payButton('Fechar ano para Lohnausweis','close-certificate')+'</div>'+payTable(['Monat','Version','Status','Bruttolohn',''],versions.map(v=>[esc(v.month),esc(v.version),esc(payLabels[v.status]||v.status),money(v.result.grossCents),payButton('Pré-visualizar','version',v.id)]))+payTable(['Lohnmonat','Bruttolohn','Beleg'],Object.entries(e.grossHistory||{}).sort((a,b)=>b[0].localeCompare(a[0])).map(([period,h])=>[esc(period),money(h.grossCents),esc(h.source)]),'Sem brutos históricos introduzidos.')+'<details><summary>Vertragsänderungen</summary>'+payTable(['Gültig ab','Lohnart','Lohn'],(e.history||[]).map(h=>[esc(h.effectiveFrom),esc(h.data?.salaryType==='monthly'?'Monatslohn':'Stundenlohn'),money(h.data?.salaryType==='monthly'?h.data.monthlySalaryCents:h.data?.hourlyRateCents||0)]))+'</details></section>';
}
function payProcessing(){
 const v=payNewest(),r=v?.result,manual=!payUsesTaskio(),employee=payEmployee();
 if(manual){
  if(!employee.history?.some(h=>h.effectiveFrom<=pay.month))return payPicker()+'<section><h2>Lohnabrechnung</h2><p>Completa o contrato de '+esc(employee.name)+' com os dados aplicáveis ao mês escolhido.</p>'+payButton('Completar contrato','employee',employee.id,true)+'</section>';
  if(!pay.state.years?.[pay.month.slice(0,4)])return payPicker()+'<section><h2>Lohnabrechnung</h2><p>Configura os ordenados da empresa para '+esc(pay.month.slice(0,4))+'.</p>'+payButton('Configurar ano','settings','',true)+'</section>';
 }
 const edit=manual?(v?'Editar folha':employee.salaryType==='monthly'?'Preparar folha':'Lançar horas'):'Calcular';
 return payPicker()+'<section><div class="row"><h2>Lohnabrechnung · '+esc(pay.month)+'</h2>'+(v?'<small>'+esc(payLabels[v.status]||v.status)+' · Version '+esc(v.version)+'</small>':'')+'</div><div class="actions">'+payButton(edit,'calculate','',true)+(manual?'':payButton('Importar do Taskio','taskio'))+(v?payButton('Pré-visualizar','doc','preview')+(v.status==='draft'&&r.validatable?payButton('Validar','validate'):'')+payButton('PDF','doc','pdf')+payButton('Imprimir','doc','print'):'')+'</div>'+(r?payTable(['Lohnart','Betrag CHF'],(r.lines||[]).map(l=>[esc(l.label),money(l.amountCents)]).concat([['Bruttolohn',money(r.grossCents)],['Nettolohn',money(r.netCents)],['Auszahlung',money(r.payoutCents)]]))+(r.issues||[]).map(i=>'<p class="error">'+esc(i)+'</p>').join(''):'')+'</section><section><h2>Documentos</h2><div class="actions">'+['Lohnjournal','Lohnkonto','Lohnausweis','Beitragsabrechnung'].map(x=>payButton(x,'report',x)).join('')+'</div></section>';
}
function payCostRange(){
 const [year,m]=pay.month.split('-');const month=Number(m);const start=pay.span==='year'?1:pay.span==='quarter'?Math.floor((month-1)/3)*3+1:month;
 return [start,pay.span==='year'?12:pay.span==='quarter'?start+2:month].map(n=>year+'-'+String(n).padStart(2,'0'));
}
function payCosts(){const [from,to]=payCostRange();const download='<a class="btn" download href="/escritorio/payroll-export/'+encodeURIComponent(pay.companyId)+'?from='+from+'&amp;to='+to+'">Exportar CSV</a>';return '<section><h2>Custos com o Pessoal</h2>'+payPicker()+payTabs([['month','Mês'],['quarter','Trimestre'],['year','Ano']],pay.span,'span')+download+(pay.costs?payTable(['Beitrag','Arbeitnehmer','Arbeitgeber','Berechnet','Bezahlt','Offen'],pay.costs.rows.map(r=>[esc(r.label),...['employeeCents','employerCents','totalCents','paidCents','pendingCents'].map(k=>money(r[k]))])):'<p>A carregar…</p>')+'</section>'}
async function payLoadCosts(){const id=pay.companyId,[from,to]=payCostRange(),d=await payRequest(payPath()+'/costs?from='+from+'&to='+to);if(pay.companyId===id&&payCostRange().join() ===[from,to].join()){pay.costs=d;render()}}
function payStrings(f,keys){return Object.fromEntries(keys.filter(k=>f[k]!=null).map(k=>[k,f[k].trim()]))}
function payNumbers(f,keys){return Object.fromEntries(keys.filter(k=>f[k]!=null&&f[k]!=='').map(k=>[k,Number(f[k])]))}
function payAmounts(f,keys){return Object.fromEntries(keys.filter(k=>f[k]!=null&&f[k]!=='').map(k=>[k,payCents(f[k])]))}
function payFileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Falha na leitura do ficheiro.'));reader.readAsDataURL(file)})}
function payCompanyForm(id){
 const c=pay.state.company;
 modal('Ficha da empresa · '+client(id).name,field('uid','UID',c.uid,'text','placeholder="CHE-…"')+field('iban','IBAN',c.iban)+field('contactPerson','Responsável',c.contactPerson)+select('companyStatus','Estado na contabilidade',[['active','Activa'],['inactive','Inactiva']],c.active===false?'inactive':'active')+'<label>Logótipo PNG ou JPEG<input id="pay-logo" type="file" accept="image/png,image/jpeg"></label>',async f=>{
  const data={...payStrings(f,['uid','iban','contactPerson']),active:f.companyStatus==='active'};const logo=$('pay-logo').files[0];
  if(logo){if(logo.size>240000||!['image/jpeg','image/png'].includes(logo.type))throw Error('Escolhe um logótipo PNG ou JPEG até 240 kB.');data.logo=await payFileData(logo)}
  await payWrite('company',{data})
 });
}
function payRates(){
 const cf=payConfig(),rates=cf.rates||{},keys=['FAK','Verwaltungskosten','BU','NBU','KTG'];
 const form=(k,i,sex)=>payPct(k+'_'+i+sex,(i==='employee'?'Arbeitnehmer':'Arbeitgeber')+' (%)',sex?rates[k]?.[sex]?.[i]:rates[k]?.[i]);
 modal('Versicherungen und Beiträge · '+pay.month.slice(0,4),keys.map(k=>'<div class="wide"><h3>'+k+'</h3></div>'+form(k,'employee','')+form(k,'employer','')+(k==='KTG'||k==='NBU'||k==='BU'?'<details class="wide"><summary>Ansätze nach Geschlecht</summary>'+['F','M'].map(s=>'<h4>'+(s==='F'?'Frauen':'Männer')+'</h4>'+form(k,'employee',s)+form(k,'employer',s)).join('')+'</details>':'')).join('')+field('fakCanton','FAK-Kanton',cf.fakCanton,'text','minlength="2" maxlength="2"')+select('ktgBasis','KTG-Basis',[['','Selecionar'],['ahv','AHV-Lohn'],['documented','Bestätigte Versicherungsbasis']],cf.ktgBasis||''),async f=>{
  const next={...rates};for(const k of keys){const entry={};for(const sex of ['','F','M']){const share={};for(const side of ['employee','employer']){const v=f[k+'_'+side+sex];if(v!=null&&v!=='')share[side]=Number(v)}if(sex){if(Object.keys(share).length)entry[sex]=share}else Object.assign(entry,share)}next[k]=entry}
  await payWrite('year',{year:Number(pay.month.slice(0,4)),data:{...cf,rates:next,ktgBasis:f.ktgBasis,fakCanton:f.fakCanton.toUpperCase()}})
 });
}
function paySettings(){
 const cf=payConfig(),opts=payOptions,align=[['left','Esquerda'],['center','Centro'],['right','Direita']];
 const settings=select('salaryCount','Monatslöhne',opts([12,13]),String(cf.salaryCount||12))+select('thirteenthMode','13. Monatslohn',[['monthly','Monatliche Auszahlung'],['accrue','Rückstellung']],cf.thirteenthMode||'accrue')+select('thirteenthBasis','Basis 13. Monatslohn',[['basic','Grundlohn'],['allWages','Gesamter Lohn']],cf.thirteenthBasis||'basic')+payInt('thirteenthPaymentMonth','Auszahlungsmonat',cf.thirteenthPaymentMonth,1,12)+payPct('vacationPercent','Ferienentschädigung (%)',cf.vacationPercent)+payPct('holidayPercent','Feiertagsentschädigung (%)',cf.holidayPercent)+payToggle('holidayIncludesVacation','Ferienentschädigung in Feiertagsbasis',cf.holidayIncludesVacation??false)+payInt('vacationDays','Ferientage pro Jahr',cf.vacationDays,0,365)+field('holidays','Feiertage',cf.holidays)+payChf('familyDefaultCents','Familienzulagen · CHF',cf.familyDefaultCents)+select('roundingCents','Rundung',[['1','CHF 0.01'],['5','CHF 0.05']],String(cf.roundingCents||1))+select('font','Schriftart',opts(['Calibri','Verdana']),cf.font||'Calibri')+select('size','Schriftgrösse',opts([9,10]),String(cf.size||10))+select('logoPosition','Posição do logótipo',align,cf.logoPosition||'left')+select('companyPosition','Posição dos dados da empresa',align,cf.companyPosition||'right')+'<iframe class="wide pay-preview" id="pay-style-preview" style="height:250px;padding:0" title="Pré-visualização da Lohnabrechnung" sandbox></iframe>';
 modal('Lohneinstellungen · '+pay.month.slice(0,4),settings,async f=>payWrite('year',{year:Number(pay.month.slice(0,4)),data:{...cf,...payStrings(f,['holidays','font','logoPosition','companyPosition','thirteenthMode','thirteenthBasis']),holidayIncludesVacation:f.holidayIncludesVacation==='1',...payNumbers(f,['salaryCount','vacationDays','roundingCents','size','vacationPercent','holidayPercent','thirteenthPaymentMonth']),...payAmounts(f,['familyDefaultCents'])}}));
 const preview=()=>{
  const f=Object.fromEntries(new FormData($('form'))),v=Object.values(pay.state.runs||{}).flat().filter(r=>r.month===pay.month).at(-1);
  const settings={...cf,font:f.font,size:Number(f.size),logoPosition:f.logoPosition,companyPosition:f.companyPosition};
  const data={period:pay.month,company:payCompany(),employee:v?.employee||{},config:settings,run:v?{...v,settings,company:payCompany()}:undefined,runs:[]};
  $('pay-style-preview').srcdoc=payrollDocumentHTML('Lohnabrechnung',data);
 };
 $('fields').querySelectorAll('select').forEach(sel=>sel.addEventListener('change',preview));preview();
}
function payEmployeeForm(id){
 const e=pay.state.employees?.[id]||{},sx=[['','Selecionar'],['F','Weiblich'],['M','Männlich']];
 const base=field('name','Name',e.name,'text','required')+field('address','Adresse',e.address)+field('birthDate','Geburtsdatum',e.birthDate,'date','required')+field('ahv','AHV-Nr.',e.ahv)+select('sex','Geschlecht',sx,e.sex)+field('iban','IBAN',e.iban)+field('startDate','Eintritt',e.startDate,'date','required')+field('endDate','Austritt',e.endDate,'date')+field('effectiveFrom','Vertrag gültig ab',id?pay.month:'','month',id?'required':'')+select('active','Status',[['1','Aktiv'],['0','Inaktiv']],e.active===false?'0':'1');
 const contract=select('salaryType','Lohnart',[['hourly','Stundenlohn'],['monthly','Monatslohn']],e.salaryType||'hourly')+payChf('hourlyRateCents','Stundenansatz · CHF',e.hourlyRateCents)+payChf('monthlySalaryCents','Monatslohn · CHF',e.monthlySalaryCents)+field('weeklyHours','Wochenstunden',e.weeklyHours,'number','min="0" max="100" step=".01" required')+payChf('bvgEmployeeCents','BVG Arbeitnehmer · CHF',e.bvgEmployeeCents)+payChf('bvgEmployerCents','BVG Arbeitgeber · CHF',e.bvgEmployerCents)+payChf('familyCents','Familienzulagen · CHF',e.familyCents??payConfig().familyDefaultCents);
 const tax=payToggle('subjectToQst','Quellensteuerpflicht',e.subjectToQst)+field('taxCanton','Quellensteuerkanton',e.taxCanton,'text','minlength="2" maxlength="2"')+field('taxCode','Tarifcode',e.taxCode)+payToggle('taxSingleEmployment','Einziges Arbeitsverhältnis',e.taxSingleEmployment).replace('select required','select')+select('taxMonthlyPay','Monatliche Auszahlung im Stundenlohn',[['unknown','Sem confirmação'],['1','Ja'],['0','Nein']],e.taxMonthlyPay==null?'unknown':e.taxMonthlyPay?'1':'0')+select('taxForeignWorkdays','Arbeitstage im Ausland',[['unknown','Sem confirmação'],['1','Ja'],['0','Nein']],e.taxForeignWorkdays==null?'unknown':e.taxForeignWorkdays?'1':'0')+field('maritalStatus','Zivilstand',e.maritalStatus)+payInt('children','Anzahl Kinder',e.children,0,30);
 modal(id?'Editar funcionário':'Adicionar funcionário',base+'<h3 class="wide">Arbeitsvertrag</h3>'+contract+'<h3 class="wide">Quellensteuer und Zulagen</h3>'+tax,async f=>{
  const data={...payStrings(f,['name','address','birthDate','ahv','sex','iban','startDate','endDate','effectiveFrom','salaryType','taxCode','maritalStatus']),...payAmounts(f,['bvgEmployeeCents','bvgEmployerCents','familyCents']),...payNumbers(f,['weeklyHours','children']),effectiveFrom:f.effectiveFrom||f.startDate.slice(0,7),active:f.active==='1',subjectToQst:f.subjectToQst==='1',taxSingleEmployment:f.taxSingleEmployment==='1',taxMonthlyPay:f.taxMonthlyPay==='1',taxForeignWorkdays:f.taxForeignWorkdays==='unknown'?null:f.taxForeignWorkdays==='1',taxCanton:f.taxCanton.toUpperCase()};
  if(data.subjectToQst&&data.taxForeignWorkdays===null)throw Error('Confirma se há dias de trabalho no estrangeiro para efeitos da Quellensteuer.');
  const k=f.salaryType==='monthly'?'monthlySalaryCents':'hourlyRateCents';if(!payCents(f[k]))throw Error('Indica o valor do salário contratado.');data[k]=payCents(f[k]);await payWrite('employee',{employeeId:id||undefined,data});
 });
}
function payCaseForm(id){
 const c=pay.state.cases?.[id]||{};
 modal(id?'Editar baixa':'Registar baixa',select('type','Fallart',payOptions(['Krankheit','Unfall']),c.type)+field('start','Beginn',c.start,'date','required')+field('end','Ende',c.end,'date')+payPct('incapacity','Arbeitsunfähigkeit (%)',c.incapacity)+payInt('waitDays','Wartefrist (Tage)',c.waitDays,0,730)+payChf('dailyBenefitCents','Taggeld diário confirmado, já ajustado à incapacidade · CHF',c.dailyBenefitCents)+field('firstBenefitDate','Erster Taggeldtag',c.firstBenefitDate,'date')+select('payer','Auszahlung',[['','Selecionar'],['employer','Über Arbeitgeber'],['insurer','Direkt durch Versicherung']],c.payer||'')+field('reference','Schadennummer',c.reference)+area('notes','Bemerkungen',c.notes),f=>payWrite('case',{employeeId:pay.employeeId,caseId:id||undefined,data:{...payStrings(f,['type','start','end','reference','notes','firstBenefitDate','payer']),...payNumbers(f,['incapacity','waitDays']),...payAmounts(f,['dailyBenefitCents'])}}));
}
function payDocData(version,absence){
 const e=payEmployee(),runs=Object.values(pay.state.runs||{}).flat().filter(v=>v.employeeId===e?.id).map(v=>({...v,period:v.month}));const v=version||payNewest();
 return {company:v?.company||payCompany(),employee:v?.employee||e,config:v?.settings||payConfig(),run:v?{...v,period:v.month}:undefined,runs,closures:pay.state.certificates?.[e?.id+'@'+pay.month.slice(0,4)]||[],period:pay.month,absence};
}
function paySupport(id){const c=pay.state.cases[id];return {...c,journal:c.journal,employee:payEmployee()}}
const payInputMoney={partialMonthlyCents:'Anteiliger Monatslohn',thirteenthBaseCents:'Basis 13. Monatslohn',extraRateCents:'Überstundenansatz',holidayCents:'Feiertagsentschädigung',vacationCents:'Ferienentschädigung',absenceCents:'Lohnkürzung Abwesenheit',sickPayCents:'Lohnfortzahlung Krankheit',accidentPayCents:'Lohnfortzahlung Unfall',ktgCents:'Krankentaggeld Versicherung',uvgCents:'Unfalltaggeld Versicherung',familyCents:'Familienzulagen',advanceCents:'Vorbezug',expensesCents:'Spesen',ktgBaseCents:'Bestätigte KTG-Basis'};
async function payCalculation(source){
 const v=payNewest(),old=v?.input||{},currentEmployee=payEmployee();
 const history=(currentEmployee.history||[]).filter(h=>h.effectiveFrom<=pay.month).sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.sequence-b.sequence);
 const e=history.at(-1)?.data||currentEmployee;
 let imported=source;if(!imported&&payUsesTaskio()&&typeof payReadTaskio==='function'){try{imported=await payReadTaskio(pay.companyId,e.id,pay.month)}catch(err){$('message').textContent=err.message}}
 const hourField=(k,t,val)=>field(k,t,val??'','number','min="0" max="744" step="any"');
 let content=(e.salaryType==='hourly'?hourField('hours',imported?'Geleistete Stunden inkl. Überstunden (Taskio)':'Normalstunden',imported?.hours??old.hours):'')+hourField('extraHours','Überstunden',old.extraHours);
 if(imported){const sourceRows=x=>Array.isArray(x)?x.map(item=>typeof item==='string'?item:[item.date||item.start||item.from,item.end||item.to,item.type||item.kind].filter(Boolean).join(' · ')).join(', '):'';content+='<div class="wide"><small>Taskio · Ferien: '+esc(sourceRows(imported.vacations)||'—')+' · Absenzen: '+esc(sourceRows(imported.absences)||'—')+'</small></div>'}
 for(const [k,label] of Object.entries(payInputMoney))content+=payChf(k,label+' · CHF',old[k]??(k==='familyCents'?e.familyCents:undefined));
 content+=select('benefitOverride','Taggeld der Versicherung',[['0','Automatische Berechnung'],['1','Bestätigte Korrektur']],old.benefitOverride?'1':'0')+field('benefitReference','Referenz der Taggeldabrechnung',old.benefitReference)+select('release13','13. Monatslohn auszahlen',[['0','Nein'],['1','Ja']],old.release13?'1':'0')+area('splits','Teilzahlungen · uma linha por pagamento (CHF | beneficiário)',(old.splitPayments||[]).map(p=>(p.amountCents/100).toFixed(2)+(p.recipient?' | '+p.recipient:'')).join('\n'));
 modal('Lohnabrechnung · '+currentEmployee.name+' · '+pay.month,content,async f=>{
  const data={...payNumbers(f,['hours','extraHours']),...payAmounts(f,Object.keys(payInputMoney)),benefitOverride:f.benefitOverride==='1',benefitReference:f.benefitReference,release13:f.release13==='1'};
  if(e.salaryType==='hourly'&&data.hours==null)throw Error('Confirma as horas efetivamente trabalhadas, incluindo zero quando aplicável.');
  if(f.splits.trim())data.splitPayments=f.splits.trim().split(/\r?\n/).map(s=>{const [amount,...parts]=s.split('|').map(t=>t.trim());if(!/^\d+(?:[.,]\d{1,2})?$/.test(amount))throw Error('Introduz um valor em CHF por linha.');return {amountCents:payCents(amount.replace(',','.')),recipient:parts.join(' | ')}});
  if(v?.status==='validated'){if(!f.reason?.trim())throw Error('Indica o motivo da correção.');data.reason=f.reason.trim()}
  await payWrite('calculate',{employeeId:e.id,month:pay.month,data,reason:data.reason});
 });
 if(v?.status==='validated')$('fields').insertAdjacentHTML('beforeend',field('reason','Motivo da correção','','text','required'));
}
function payAttachment(){
 const cases=Object.values(pay.state.cases).filter(c=>c.employeeId===pay.employeeId);
 modal('Anexar documento','<label class="wide">Documento · PDF, JPEG ou PNG<input type="file" id="pay-file" required accept=".pdf,.jpeg,.jpg,.png"></label>'+field('month','Lohnmonat','','month')+select('caseId','Versicherungsfall',[['none','Sem associação'],...cases.map(c=>[c.id,c.type+' · '+c.start])],'none'),async f=>{
  const file=$('pay-file').files[0];if(!file||file.size>10485760)throw Error('Escolhe um ficheiro até 10 MB.');
  const query=new URLSearchParams({name:file.name});if(f.caseId!=='none')query.set('caseId',f.caseId);if(f.month)query.set('month',f.month);
  const d=await payRequest(payPath()+'/files/'+encodeURIComponent(pay.employeeId)+'?'+query,{method:'PUT',headers:{'X-RAV-Write':'1','If-Match':pay.rev},body:file});Object.assign(pay,{state:d.state,rev:d.rev});render();
 });
}
async function payAction(a,k){
 switch(a){
 case 'nav':{
  if(!pay.companyId||!pay.state)break;
  if(k==='express'){location.assign('/escritorio/express/'+encodeURIComponent(pay.companyId));return}
  if(k.startsWith('employee:')){
   const tab=k.slice('employee:'.length),employee=payEmployee();
   if(!employee||!payEmployeeSections.some(([key])=>key===tab)||employee.archiveOnly&&!['pessoa','processar'].includes(tab))break;
   pay.area='ordenados';pay.tab=tab;
  }else if(payCompanySections.some(([key])=>key===k)){
   Object.assign(pay,{area:'empresa',tab:k,employeeId:''});
  }else if(k==='ordenados'||k==='custos'){
   Object.assign(pay,{area:k,tab:'dados',employeeId:'',costs:null});
  }else break;
  payCloseMenu();render();if(pay.area==='custos')await payLoadCosts();break;
 }
 case 'list':{
  const directoryStatus=k==='inactive'?'inactive':'active';
  const inDirectory=screen==='Contabilidade'&&!pay.companyId;
  const directoryExpanded=Boolean(k)&&!(inDirectory&&pay.directoryStatus===directoryStatus&&pay.directoryExpanded);
  const directory=inDirectory&&k?pay:await payRequest('/escritorio/payroll');
  const {companyIds,inactiveCompanyIds=[]}=directory;
  Object.assign(pay,{companyIds,inactiveCompanyIds,directoryStatus,directoryExpanded,companyId:'',state:null,employeeId:'',query:''});
  screen='Contabilidade';render();
  if(k)$('nav').querySelector('[data-act="pay-list"][data-id="'+directoryStatus+'"]')?.focus();
  break;
 }
 case 'open':await payOpen(k);break;
 case 'area':pay.area=k;pay.tab='dados';pay.employeeId='';pay.costs=null;render();if(k==='custos')await payLoadCosts();break;
 case 'tab':pay.tab=k;render();break;
 case 'span':pay.span=k;pay.costs=null;render();await payLoadCosts();break;
 case 'company':payCompanyForm(pay.companyId);break;
 case 'identity':await action('edit',pay.companyId);break;
 case 'archive-roster':{
  modal('Importar fichas do arquivo','<label class="wide">Índice de funcionários (JSON)<input type="file" id="pay-archive-index" required accept=".json"></label>',async()=>{
   const input=JSON.parse(await $('pay-archive-index').files[0].text());
   await payWrite('archiveRoster',{companyId:input.companyId,employees:input.employees});
  });break;
 }
 case 'roster-taskio':await payWrite('taskioRoster');$('message').textContent='Equipa conferida com o Taskio.';break;
 case 'link-taskio':await payLinkTaskio(pay.companyId);break;
 case 'monthly':pay.employeeId=k;pay.tab='processar';render();break;
 case 'person':pay.employeeId=k;pay.tab='pessoa';render();break;
 case 'employee':payEmployeeForm(k);break;
 case 'rates':payRates();break;
 case 'others':payOtherRates();break;
 case 'close-certificate':await payrollCloseCertificate();break;
 case 'settings':paySettings();break;
 case 'tax':{
  const cantons='AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH'.split(' ');
  modal('Quellensteuertarife ESTV',select('canton','Kanton',[['','Selecionar'],...payOptions(cantons)],'')+field('year','Steuerjahr',pay.month.slice(0,4),'number','required min="1900" max="2099"')+'<label class="wide">TXT original da ESTV (opcional)<input type="file" id="pay-tariff-file" accept=".txt"></label>',async f=>{
   const file=$('pay-tariff-file').files[0];
   if(!file)return payWrite('taxTable',{year:Number(f.year),canton:f.canton});
   const d=await payRequest(payPath()+'/tax/'+f.year+'/'+encodeURIComponent(f.canton),{method:'PUT',headers:{'X-RAV-Write':'1','If-Match':pay.rev},body:file});
   Object.assign(pay,{state:d.state,rev:d.rev});render();
  });break;
 }
 case 'history':modal('Registar bruto histórico',field('month','Lohnmonat',pay.month,'month','required')+payChf('gross','Bruttolohn · CHF',null,true)+field('source','Recibo ou documento de origem','','text','required'),f=>payWrite('history',{employeeId:pay.employeeId,month:f.month,grossCents:payCents(f.gross),source:f.source}));break;
 case 'case':payCaseForm(k);break;
 case 'attachment':payAttachment();break;
 case 'taskio':{const d=await payImportTaskio(pay.companyId,pay.employeeId,pay.month);if(d)await payCalculation(d);break}
 case 'calculate':await payCalculation(null);break;
 case 'validate':await payWrite('validate',{employeeId:pay.employeeId,month:pay.month});break;
 case 'doc':await payrollDocument('Lohnabrechnung',payDocData(),k);break;
 case 'report':{
  const data=payDocData();if(k==='Beitragsabrechnung')data.runs=Object.values(pay.state.runs||{}).flat();
  await payrollDocument(k,data,k==='Lohnausweis'?'pdf':'preview');break;
 }
 case 'version':{const v=Object.values(pay.state.runs||{}).flat().find(v=>v.id===k);if(v){const data=payDocData(v);data.period=v.month;await payrollDocument('Lohnabrechnung',data,'preview')}break}
 case 'journal-case':case 'support-case':{
  const c=paySupport(k),data=payDocData(undefined,c);data.run=undefined;data.company=payCompany();data.period=c.start.slice(0,7);await payrollDocument(a==='journal-case'?'Versicherungsbericht':'Taggeldnachweis',data,'preview');break;
 }
 case 'payment':{
  const d=await payRequest(payPath()+'/costs?from='+pay.month+'&to='+pay.month),open=d.rows.filter(r=>r.pendingCents>0);
  if(!open.length)throw Error('Não existem contribuições validadas em aberto neste mês.');
  modal('Registar pagamento · '+pay.month,select('label','Beitrag',open.map(r=>[r.label,r.label+' · '+money(r.pendingCents)]),open[0].label)+payChf('amount','Zahlung · CHF',null,true)+field('reference','Zahlungsreferenz','','text','required'),f=>payWrite('payment',{month:pay.month,label:f.label,amountCents:payCents(f.amount),reference:f.reference}));break;
 }
 }
}
document.addEventListener('input',event=>{
 if(event.target.id==='pay-filter'){
  pay.query=event.target.value;$('pay-companies').innerHTML=payCompanyList();
 }
});
document.addEventListener('change',async event=>{
 if(event.target.id!=='pay-month'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value))return;
 pay.month=event.target.value;pay.costs=null;render();if(pay.area==='custos')try{await payLoadCosts()}catch(e){$('message').textContent=e.message}
});
async function payLaunch(){
 if(new URLSearchParams(location.search).has('taskio')){try{await refresh();const id=await payResolveTaskio();if(id)await payOpen(id,'ordenados');else throw Error('A empresa do Taskio ainda não tem uma ficha associada.')}catch(e){$('message').textContent=e.message}}
 else if(['ordenados','contabilidade'].includes(new URLSearchParams(location.search).get('area'))){
  try{await refresh();await payAction('list','');const id=new URLSearchParams(location.search).get('empresa');if(id&&pay.companyIds.includes(id))await payOpen(id)}catch(e){$('message').textContent=e.message}
 }else {
  const query=new URLSearchParams(location.search);
  screen=officeSections.find(([,key])=>key===query.get('area'))?.[0]||'Início';
  if(screen==='Clientes')current=query.get('cliente')||'';
  await sync();
 }
}

function payOtherRates(){
 const config=payConfig(),rates=config.rates||{},extra=rates.others||[],baseOptions=[['ahv','AHV-Lohn'],['uvg','UVG-Lohn'],['contributions','AHV/IV/EO-Beiträge']];
 const row=(r={})=>'<div class="wide item" data-extra><div class="grid">'+field('extraName','Bezeichnung',r.name)+select('extraBase','Bemessungsgrundlage',baseOptions,r.base)+payPct('extraEmployee','Arbeitnehmer (%)',r.employee)+payPct('extraEmployer','Arbeitgeber (%)',r.employer)+'</div><button type="button" data-remove>Remover</button></div>';
 modal('Outras contribuições','<div class="wide" id="pay-extra">'+extra.map(row).join('')+'</div><button type="button" id="pay-add-extra">Adicionar contribuição</button>',async()=>{
  const others=Array.from($('pay-extra').querySelectorAll('[data-extra]'),node=>{
   const value=k=>node.querySelector('[name="'+k+'"]').value.trim();
   if(!value('extraName')||!value('extraEmployee')||!value('extraEmployer'))throw Error('Preenche o nome e ambas as taxas, incluindo zero quando aplicável.');
   return {name:value('extraName'),base:value('extraBase'),employee:Number(value('extraEmployee')),employer:Number(value('extraEmployer'))};
  });await payWrite('year',{year:Number(pay.month.slice(0,4)),data:{...config,rates:{...rates,others}}})
 });
 $('pay-add-extra').onclick=()=>$('pay-extra').insertAdjacentHTML('beforeend',row());
 $('pay-extra').onclick=e=>{if(e.target.hasAttribute('data-remove'))e.target.closest('[data-extra]').remove()};
}
