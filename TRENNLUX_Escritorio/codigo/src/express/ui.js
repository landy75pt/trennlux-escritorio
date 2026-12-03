const exEl=id=>document.getElementById(id);
const exEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const exBtn=(label,act,id='',cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+exEsc(id)+'">'+exEsc(label)+'</button>';
const exField=(name,label,v='',type='text',attrs='')=>'<label>'+exEsc(label)+'<input name="'+name+'" type="'+type+'" value="'+exEsc(v)+'" '+attrs+'></label>';
const exSelect=(name,label,options,value)=>'<label>'+exEsc(label)+'<select name="'+name+'">'+options.map(([k,t])=>'<option value="'+exEsc(k)+'" '+(k===value?'selected':'')+'>'+exEsc(t)+'</option>').join('')+'</select></label>';
const exCheckBox=(name,label,checked=false)=>'<label style="display:block"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'> '+exEsc(label)+'</label>';
const exTable=(heads,rows,empty='Sem registos.')=>rows.length?'<div class="table"><table><thead><tr>'+heads.map(x=>'<th>'+exEsc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="empty">'+exEsc(empty)+'</p>';
const exUrl=new URL(location.href),exBase=exUrl.pathname,exCompany=exBase.split('/').at(-1);
let exData,exProject=exUrl.searchParams.get('project')||'',exTab=exUrl.searchParams.get('view')==='plan'?'plan':'projects',exFilter='pending',exOffset=0,exPlanSearch='',exBusy=false,exPollTimer,exAction,exPairGroup='',exQueue=Promise.resolve();
const exSelected=new Set();
const exNotice=(t,bad=false)=>{exEl('notice').textContent=t;exEl('notice').classList.toggle('warn',bad)};
function exChangeURL(){
 const u=new URL(location.href);u.search='';if(exProject)u.searchParams.set('project',exProject);if(exTab==='plan')u.searchParams.set('view','plan');history.replaceState(null,'',u);
}
function exApiPath(endpoint='api',id=exProject){return exBase+'/'+endpoint+(id?'?project='+encodeURIComponent(id):'')}
async function exRequest(url,options){
 const res=await fetch(url,{cache:'no-store',...options});const data=await res.json().catch(()=>({}));
 if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Object.assign(Error(data.error||(res.status===401?'A sessão terminou. Volta a entrar no Escritório.':'Não foi possível guardar ou ler os dados.')),{status:res.status});return data;
}
function exSave(action,data={}){
 const id=exProject;
 const job=exQueue.then(async()=>{
  if(id!==exProject)throw Error('O projeto aberto mudou.');
  try{
   const reply=await exRequest(exApiPath('api',id),{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({...data,rev:exData.rev,action})});
   if(reply.file){const p=exP(),f=p.files[reply.file];f.count=reply.count;if(reply.page)f.pages[reply.page]=reply.pageState;p.opening=reply.opening;p.closing=reply.closing;exData.rev=reply.rev}
   else exData=reply;
  }catch(e){if(e.status===409){exData=await exRequest(exApiPath('api',id));exRender()}throw e}
  if(action==='new'){exProject=exData.project.id;exChangeURL()}
 });exQueue=job.catch(()=>{});return job;
}
const exP=()=>exData.project;
const exStatusOf=p=>exData.projects.find(x=>x.id===p.id)?.status||'novo';
const exMoney=n=>n==null?'—':new Intl.NumberFormat('de-CH',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
const exValue=n=>n==null?'':(n/100).toFixed(2);
const exDateView=d=>d?d.split('-').reverse().join('.'):'—';
const exFrozen=()=>!!(exP()?.closed||exP()?.archived);
const exOptions=()=>Object.entries(exData.accounts).sort(([a],[b])=>a.localeCompare(b));
const exAccountList=()=>'<datalist id="accountChoices">'+exOptions().map(([n,a])=>'<option value="'+n+'">'+exEsc(a.label)+(a.provisional?' · provisória':'')+'</option>').join('')+'</datalist>';
const exMoneyInput=(k,t,n)=>exField(k,t,exValue(n),'text','inputmode="decimal"');
function exReadNumber(v){if(!v.trim())return null;const n=exParseMoney(v);if(n==null)throw Error('Montante inválido. Usa duas casas decimais.');return n}
function exModal(title,fields,callback,submit='Guardar'){
 exAction=callback;exEl('dialogTitle').textContent=title;exEl('fields').innerHTML=fields;exEl('submit').textContent=submit;exEl('formError').textContent='';if(!exEl('dialog').open)exEl('dialog').showModal();
}
exEl('cancel').onclick=()=>exEl('dialog').close();
exEl('form').onsubmit=async e=>{
 e.preventDefault();const button=exEl('submit');button.disabled=true;
 try{const result=await exAction(Object.fromEntries(new FormData(e.target)));if(result!==false){exEl('dialog').close();exRender()}}catch(err){exEl('formError').textContent=err.message}finally{button.disabled=false}
};
function exIndex(){
 return '<h1>Contabilidade Express</h1><p class="subtitle">'+exEsc(exData.company)+'</p><section><div class="bar"><h2>Projetos</h2>'+exBtn('Novo projeto','new','','primary')+'</div>'+exTable(['Projeto','Banco','Ano','Estado',''],exData.projects.map(p=>[exEsc(p.name),exEsc(p.bank),p.year,'<span class="status">'+exEsc(p.status)+'</span>',exBtn('Abrir','open',p.id)]),'Ainda não há projetos nesta empresa.')+'</section>';
}
function exPlanRows(){return exTable(['Conta','Designação','Origem',''],exOptions().filter(([n,a])=>exNorm(n+' '+a.label).includes(exNorm(exPlanSearch))).map(([n,a])=>[n,exEsc(a.label),a.provisional?'Provisória':'Confirmada',exBtn('Editar','editAccount',n,'link')]),'Nenhuma conta corresponde à pesquisa.')}
function exPlan(){
 return '<h1>Plano de contas</h1><p class="subtitle">'+exEsc(exData.company)+'</p><section><div class="actions">'+exBtn('Criar conta','addAccount','','primary')+exBtn('Importar plano de contas ShakeHands','import')+exBtn('Configurar classificação','roles')+'</div><label>Pesquisar conta<input type="search" id="planSearch" value="'+exEsc(exPlanSearch)+'"></label><div id="planRows">'+exPlanRows()+'</div></section>';
}
function exMetrics(fields){return '<div class="metrics">'+fields.map(([t,v])=>'<div><span>'+exEsc(t)+'</span><output>'+exEsc(exMoney(v))+'</output></div>').join('')+'</div>'}
function exJobBox(p){
 const j=p.job,files=Object.values(p.files);
 if(!j)return '';
 const done=files.reduce((n,f)=>n+Object.keys(f.pages).length,0),total=files.reduce((n,f)=>n+f.count,0),known=files.every(f=>f.count);
 const detail=done+' página(s) guardada(s)'+(known?' de '+total:' · a apurar o total')+' · '+p.rows.length+' movimentos';
 return '<div class="job" role="status"><strong>'+exEsc(j.phase)+'</strong>'+(j.phase?.includes('fila para OCR')?'<p>O serviço de OCR recolhe as leituras pendentes de hora a hora. Podes fechar a aplicação.</p>':'')+'<p>'+exEsc(detail)+'</p>'+(total&&known?'<progress value="'+done+'" max="'+total+'"></progress>':'')+
 Object.entries(j.failures||{}).map(([file,msg])=>'<p class="warn">'+exEsc((p.files[file]?.name||'Documento')+' · '+msg)+'</p>').join('')+'</div>';
}
function exAnalysisSummary(s){
 return '<section><h2>Resumo da análise</h2><div class="metrics">'+[['Analisados',s.analyzed],['Classificados automaticamente',s.automatic],['Confirmados por ti',s.confirmed],['Pendentes',s.pending],['Possíveis duplicados',s.duplicateCount],['Erros de leitura',s.errors],['Páginas por conferir',s.pageIssues],['Comprovativos por associar',s.unlinked]].map(([label,n])=>'<div><span>'+exEsc(label)+'</span><output>'+n+'</output></div>').join('')+'</div></section>';
}
function exFiles(p){
 const frozen=exFrozen(),files=Object.values(p.files);
 const running=['running','queued'].includes(p.job?.state);
 const pick=(id,title)=>'<label class="button file-pick">'+title+'<input aria-label="'+title+'" id="'+id+'" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff" '+(exBusy?'disabled':'')+'></label>';
 return '<section><div class="bar"><h2>Extratos e documentos</h2><div class="actions">'+(!frozen?pick('attachFiles','Anexar extratos')+pick('attachDocs','Anexar comprovativos')+(!running?exBtn(p.started?'Retomar leitura':'Começar','start','','primary'):'')+exBtn('Reclassificar automaticamente','reclassify'):'')+'</div></div><div id="jobStatus">'+exJobBox(p)+'</div>'+(!files.length?'<p class="empty">Anexa um extrato ou um comprovativo em PDF ou imagem.</p>':'')+files.map(f=>'<details class="file"><summary>'+exEsc(f.name)+(f.kind==='support'?' · comprovativo':'')+' · '+Object.keys(f.pages).length+' / '+(f.count||'—')+' páginas</summary><p><a href="'+exEsc(exApiPath('file/'+f.id))+'" download="'+exEsc(f.name)+'">Descarregar original</a></p>'+Object.entries(f.pages).map(([i,pg])=>'<details><summary>Página '+i+(pg.ocr?' · scanner':'')+(pg.issue?' · '+(pg.checked?'conferida':'por conferir'):'')+'</summary>'+(pg.document?'<p>'+exEsc(pg.document.title||'Comprovativo')+(pg.document.account?' · '+exEsc(pg.document.account)+' '+exEsc(exData.accounts[pg.document.account]?.label)+' · '+exEsc(pg.document.basis):' · Conta por identificar')+'</p>'+(!frozen?exBtn('Confirmar conta do documento','documentClass',f.id+'/'+i):'')+'<p>'+exEsc(pg.document.row?'Associado ao movimento · '+(p.rows.find(r=>r.id===pg.document.row)?.description||''):'Comprovativo por associar')+'</p>':'')+(pg.issue?'<p class="warn">'+exEsc(pg.issue)+'</p>':'')+exBtn('Ver texto lido','evidence',f.id+'/'+i)+(!frozen?exBtn('Adicionar movimento','manual',f.id+'/'+i)+(pg.issue&&!pg.checked?exBtn('Conferi esta página','checkPage',f.id+'/'+i):''):'')+'</details>').join('')+'</details>').join('')+'</section>';
}
function exRowView(r,summary){
 const frozen=exFrozen(),why=exPending(exData,r,summary.duplicates,exP()),dup=summary.duplicates.has(r.id);
 const control=side=>frozen?exEsc(r[side]):'<input class="pair" aria-label="'+side+' · '+exEsc(r.description)+'" data-side="'+side+'" data-row="'+r.id+'" list="accountChoices" inputmode="search" value="'+exEsc(r[side])+'">';
 const decision=frozen?'':r.excluded?exBtn('Repor','restoreRow',r.id,'link'):(dup&&!r.keep?exBtn('Manter','keep',r.id,'link')+' · ':'')+exBtn('Editar','editRow',r.id,'link')+(dup?' · '+exBtn('Excluir','exclude',r.id,'link'):'');
 return '<tr><td>'+(!frozen&&!r.excluded?'<input type="checkbox" data-select-row="'+r.id+'" aria-label="Selecionar movimento" '+(exSelected.has(r.id)?'checked':'')+'> ':'')+exDateView(r.date)+'</td><td>'+exEsc(r.description||'Sem descrição')+'<small>'+exEsc(r.reference?r.reference+' · ':'')+'<a target="_blank" rel="noopener" href="'+exEsc(exApiPath('file/'+r.file)+'&preview=1#page='+r.page)+'">'+exEsc(exP().files[r.file]?.name+' · p. '+r.page)+'</a>'+'</small><small class="'+(why?'warn':'')+'">'+exEsc(r.excluded?'Excluído':why||r.reason)+'</small>'+(r.document?'<small>Comprovativo · '+exEsc(exP().files[r.document.file]?.name)+' · p. '+r.document.page+'</small>':'')+(r.external?'<small><a target="_blank" rel="noopener noreferrer" href="https://www.wikidata.org/wiki/'+exEsc(r.external.qid)+'">Fonte pública</a> · '+exEsc(r.external.description)+'</small>':'')+'</td><td class="amount" data-label="'+(r.direction==='in'?'Entrada':r.direction==='out'?'Saída':'Sentido por confirmar')+'">'+(r.direction==='out'?'−':r.direction==='in'?'+':'')+exMoney(r.cents)+'</td><td>'+decision+'</td><td data-label="Soll">'+control('soll')+'</td><td data-label="Haben">'+control('haben')+'</td></tr>';
}
function exTransactions(p,s){
 const rows=exSortRows(p.rows).filter(r=>exFilter==='pending'?!!exPending(exData,r,s.duplicates,p):exFilter==='group'?r.soll+'/'+r.haben===exPairGroup&&!r.excluded&&!exPending(exData,r,s.duplicates,p):exFilter==='carlos'?r.partyScope==='carlos':exFilter==='excluded'?r.excluded:true);
 exOffset=Math.max(0,Math.min(exOffset,Math.max(0,Math.ceil(rows.length/50)-1)));
 const tabs=[['pending','Por confirmar ('+s.pending+')'],['all','Todos ('+p.rows.length+')'],['excluded','Excluídos ('+s.excluded+')']];
 if(p.rows.some(r=>r.partyScope==='carlos'))tabs.push(['carlos','Carlos Silva']);
 if(exFilter==='group')tabs.push(['group','Soll/Haben '+exPairGroup]);
 return '<section id="movements"><div class="bar"><h2>Movimentos</h2>'+(!exFrozen()?'<div class="actions">'+exBtn('Selecionar página','selectPage',rows.slice(exOffset*50,(exOffset+1)*50).filter(r=>!r.excluded).map(r=>r.id).join(','))+exBtn('Corrigir seleção ('+exSelected.size+')','bulk')+'</div>':'')+'</div><div class="actions tabs">'+tabs.map(([k,t])=>'<button data-act="filter" data-id="'+k+'" aria-pressed="'+(exFilter===k)+'">'+exEsc(t)+'</button>').join('')+'</div>'+(rows.length?'<div class="table transactions"><table><thead><tr>'+['Data','Descrição e referência','Valor','Revisão','Soll','Haben'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(exOffset*50,(exOffset+1)*50).map(r=>exRowView(r,s)).join('')+'</tbody></table></div>':'<p class="empty">'+(exFilter==='pending'?'Sem movimentos por confirmar.':'Sem movimentos nesta vista.')+'</p>')+(rows.length>50?'<div class="actions">'+exBtn('Anterior','prev')+(exOffset+1)+' / '+Math.ceil(rows.length/50)+exBtn('Seguinte','next')+'</div>':'')+'</section>';
}
function exProjectPage(){
 const p=exP(),s=exSummary(exData,p),frozen=exFrozen();
 return '<h1>'+exEsc(p.name)+'</h1><p class="subtitle">'+exEsc([p.bank,p.year,p.currency,exStatusOf(p)].join(' · '))+'</p>'+exFiles(p)+exAnalysisSummary(s)+'<section><div class="bar"><h2>Controlo de saldo bancário</h2>'+(!frozen?exBtn('Editar saldos','bounds'):'')+'</div>'+exMetrics([['Saldo inicial',p.opening],['Entradas',s.incoming],['Saídas',s.outgoing],['Saldo calculado',s.calculated],['Saldo final do extrato',p.closing],['Diferença',s.diff]])+'</section>'+exTransactions(p,s)+'<section><h2>Conta corrente Inhaber</h2>'+exMetrics([['Total colocado',s.placed],['Total retirado',s.taken],['Diferença',s.difference]])+'</section><section><h2>Resumo por Soll/Haben</h2>'+exTable(['Soll','Haben','Movimentos','Total · '+p.currency,''],s.groups.map(g=>[g.soll,g.haben,g.count,exMoney(g.total),exBtn('Ver movimentos','group',g.soll+'/'+g.haben,'link')]),'Ainda não há movimentos classificados para agrupar.')+(s.pending?'<p class="muted">O resumo inclui os movimentos já confirmados ou classificados sem dúvidas.</p>':'')+'</section><section><h2>Validação e exportação</h2>'+(s.issues.length?'<ul>'+s.issues.map(t=>'<li>'+exEsc(t)+'</li>').join('')+'</ul>':'')+(s.provisional.length?'<p>Contas provisórias utilizadas · '+s.provisional.join(', ')+'</p>':'')+'<div class="actions">'+(!frozen?exBtn('Está tudo OK','finish','','primary'):p.closed&&!p.archived?exBtn('Reabrir projeto','reopen'):'')+exBtn('Imprimir','print')+exBtn('Exportar PDF','pdf')+exBtn('Exportar Excel','xlsx')+exBtn(p.archived?'Restaurar projeto':'Arquivar','archive')+'</div></section>'+exAccountList();
}
function exRender(){
 exEl('company').textContent=exData.company;exEl('back').href='/escritorio?area=contabilidade&empresa='+encodeURIComponent(exCompany);
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.act===exTab?'page':'false'));
 exEl('view').innerHTML=exTab==='plan'?exPlan():exP()?exProjectPage():exIndex();
}
function exClearProject(){exSelected.clear();exProject='';exData.project=null;exFilter='pending';exOffset=0}
function exRowForm(r,file,page){
 const p=exP(),accounts=exAccountList().replace('id="accountChoices"','id="formAccounts"');
 const fields=exField('date','Data',r.date,'date','required')+exField('description','Descrição',r.description,'text','required')+exField('reference','Referência',r.reference)+exMoneyInput('amount','Valor em '+p.currency,r.cents)+exSelect('direction','Entrada ou saída',[['','Escolher'],['in','Entrada'],['out','Saída']],r.direction)+ '<div class="grid">'+exField('soll','Soll',r.soll,'text','list="formAccounts" required')+exField('haben','Haben',r.haben,'text','list="formAccounts" required')+'</div>'+accounts;
 exModal(r.id?'Conferir movimento':'Adicionar movimento',fields,async v=>{await exSave(r.id?'row':'manual',{...v,cents:exReadNumber(v.amount),confirm:true,row:r.id,file,page})},'Confirmar e memorizar');
}
async function exPick(accept,multiple=false){
 return new Promise(resolve=>{const input=document.createElement('input');input.type='file';input.accept=accept;input.multiple=multiple;input.onchange=()=>resolve([...input.files]);input.oncancel=()=>resolve([]);input.click()});
}
async function exAttach(files,kind){
 for(const [i,file] of files.entries()){
  if(!/\.(pdf|png|jpe?g|webp|bmp|tiff?)$/i.test(file.name)||!file.size||file.size>96*1024*1024)throw Error('Formato não suportado ou ficheiro superior a 96 MB.');
  exNotice('A guardar '+(i+1)+' de '+files.length+' · '+file.name);
  const {default:SHA256}=await import(exAsset+'sha256.mjs'),hash=new SHA256();
  const chunkSize=128*1024;
  for(let start=0;start<file.size;start+=chunkSize)hash.update(new Uint8Array(await file.slice(start,start+chunkSize).arrayBuffer()));
  const id=hash.digest('hex');
  if(exP().files[id]){exNotice('Este extrato já está anexado.');continue}
  await exRequest(exApiPath('file/'+id),{method:'PUT',headers:{'X-RAV-Write':'1','X-File-Size':String(file.size)},body:file});await exSave('attach',{file:id,name:file.name,kind});exRender();exNotice('Extrato guardado · '+file.name);
 }
}
async function exAnalyse(action='start'){
 await exSave(action);exRender();exStartPolling();exNotice(action==='reclassify'?'Classificação atualizada. O servidor verifica os documentos e as fontes disponíveis.':'Análise em fila no servidor. Podes fechar a aplicação.');
}
function exStartPolling(){
 clearTimeout(exPollTimer);
 if(!exProject||!['queued','running'].includes(exP()?.job?.state))return;
 const id=exProject;
 exPollTimer=setTimeout(async()=>{
  try{
   if(id!==exProject)return;
   const data=await exRequest(exApiPath('progress',id)+'&since='+encodeURIComponent(exData.rev));
   if(id!==exProject||!data.changed&&data.rev===exData.rev)return;
   if(exBusy||exEl('dialog').open||document.activeElement?.dataset?.row)return;
   await exQueue;
   const fresh=await exRequest(exApiPath('api',id));
   if(id===exProject&&!exEl('dialog').open&&!exBusy){exData=fresh;exRender()}
  }catch(err){exNotice('Ligação interrompida. A página volta a consultar o progresso do servidor.',true)}
  finally{if(id===exProject)exStartPolling()}
 },5000);
}
async function exResume(){
 const p=exP();
 if(p?.started&&!p.job&&!exFrozen()&&Object.values(p.files).some(f=>!f.count||Object.keys(f.pages).length<f.count))await exAnalyse();
 else exStartPolling();
}
async function exSheetJS(){if(!window.XLSX)await exLoadScript('/escritorio/sheetjs.js');return window.XLSX}
function exDecode(bytes){
 if(bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes);
 if(bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{return new TextDecoder('windows-1252').decode(bytes)}
}
async function exImport(){
 const [file]=await exPick('.csv,.txt,.tsv,.xls,.xlsx');if(!file)return;
 const X=await exSheetJS(),bytes=new Uint8Array(await file.arrayBuffer());
 const binary=/\.xlsx?$/i.test(file.name),book=X.read(binary?bytes:exDecode(bytes),{type:binary?'array':'string',raw:true});
 const matrix=X.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:'',raw:false,blankrows:false});
 if(!matrix.length)throw Error('O ficheiro está vazio.');
 const first=matrix[0].map(x=>String(x).trim());const opts=Array.from({length:Math.max(...matrix.slice(0,100).map(r=>r.length))},(_,i)=>[String(i),(i+1)+' · '+(first[i]||'Coluna sem título')]);
 const codeColumn=first.findIndex(t=>/konto(?:nummer|nr)?$|conta|compte|number/i.test(t)),labelColumn=first.findIndex(t=>/bezeichnung|nome|designa|libell|description|name/i.test(t));
 exModal('Colunas do plano ShakeHands','<p>'+exEsc(file.name)+'</p>'+exSelect('codeCol','Número da conta',opts,String(Math.max(0,codeColumn)))+exSelect('labelCol','Designação',opts,String(labelColumn>=0?labelColumn:1)),async v=>{
  if(v.codeCol===v.labelCol)throw Error('Escolhe duas colunas diferentes.');
  const accounts=matrix.map(row=>({code:String(row[v.codeCol]??'').trim(),label:String(row[v.labelCol]??'').trim()})).filter(a=>exCode(a.code)&&a.label);
  if(!accounts.length)throw Error('Não foram encontradas contas numéricas com designação nas colunas escolhidas.');
  if(new Set(accounts.map(a=>a.code)).size!==accounts.length)throw Error('Existem números de conta repetidos. Confere as colunas ou o ficheiro.');
  const prov=exOptions().filter(([,a])=>a.provisional);
  const options=accounts.map(a=>[a.code,a.code+' · '+a.label]);
  exModal('Confirmar mapeamento','<p>'+accounts.length+' contas a importar. Escolhe o destino de cada conta provisória. A confirmação atualiza os projetos e as correções memorizadas desta empresa.</p>'+prov.map(([n,a])=>{
   const same=accounts.find(v=>v.code===n),nameMatch=accounts.filter(v=>exNorm(v.label)===exNorm(a.label));
   return exSelect('map'+n,n+' · '+a.label,[['','Manter provisória'],...options],same?.code||(nameMatch.length===1?nameMatch[0].code:''));
  }).join('')+'<details><summary>Ver contas a importar</summary>'+exTable(['Número','Designação'],accounts.map(a=>[a.code,exEsc(a.label)]))+'</details>',async fields=>{
   const mapping={};for(const [n] of prov)if(fields['map'+n])mapping[n]=fields['map'+n];
   await exSave('import',{accounts,mapping});exNotice('Plano ShakeHands importado e mapeamento guardado.');
  },'Confirmar importação');return false;
 },'Rever mapeamento');
}
function exReports(){
 const p=exP(),s=exSummary(exData,p),details=exSortRows(p.rows),money=n=>n==null?'':n/100;
 return [
  ['Projeto',[['Empresa',exData.company],['Projeto',p.name],['Banco',p.bank],['Ano',p.year],['Moeda',p.currency],['Estado',exStatusOf(p)],['Analisados',s.analyzed],['Classificados automaticamente',s.automatic],['Confirmados manualmente',s.confirmed],['Pendentes',s.pending],['Possíveis duplicados',s.duplicateCount],['Erros de leitura',s.errors],['Diferenças e pendências',s.issues.join(' ')],['Contas provisórias usadas',s.provisional.join(', ')]]],
  ['Saldos e Inhaber',[['Controlo',p.currency],...Object.entries({'Saldo inicial':p.opening,'Entradas':s.incoming,'Saídas':s.outgoing,'Saldo calculado':s.calculated,'Saldo final do extrato':p.closing,'Diferença bancária':s.diff,'Colocado pelo Inhaber':s.placed,'Retirado pelo Inhaber':s.taken,'Diferença Inhaber':s.difference}).map(([k,v])=>[k,money(v)])]],
  ['Soll-Haben',[['Soll','Haben','Movimentos','Total '+p.currency],...s.groups.map(g=>[g.soll,g.haben,g.count,money(g.total)])]],
  ['Movimentos',[['Data','Descrição','Referência','Sentido','Valor '+p.currency,'Soll','Haben','Estado','Extrato','Página'],...details.map(r=>[r.date,r.description,r.reference,r.direction==='in'?'Entrada':r.direction==='out'?'Saída':'',money(r.cents),r.soll,r.haben,r.excluded?'Excluído':exPending(exData,r,s.duplicates,p)||'Classificado',p.files[r.file].name,r.page])]],
  ['Extratos',[['Nome','Páginas lidas','Total de páginas'],...Object.values(p.files).map(f=>[f.name,Object.keys(f.pages).length,f.count||''])]],
  ['Plano de contas',[['Número','Designação','Estado'],...exOptions().map(([n,a])=>[n,a.label,a.provisional?'Provisória':'Confirmada'])]]
 ];
}
function exDownload(name,blob){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
const exFilename=()=>[exData.company,exP().name,exP().year].join(' - ').replace(/[\\/:*?"<>|]/g,'-');
async function exExportExcel(){
 const X=await exSheetJS(),book=X.utils.book_new();
 for(const [title,rows] of exReports()){
  const sheet=X.utils.aoa_to_sheet(rows);sheet['!cols']=rows[0].map((_,i)=>({wch:Math.max(10,Math.min(58,Math.max(...rows.slice(0,500).map(r=>String(r[i]??'').length))+2))}));
  const col=title==='Movimentos'?4:title==='Soll-Haben'?3:title==='Saldos e Inhaber'?1:-1;
  if(col>=0)for(let r=1;r<rows.length;r++){const cell=sheet[X.utils.encode_cell({r,c:col})];if(cell?.t==='n')cell.z='#,##0.00'}
  X.utils.book_append_sheet(book,sheet,title);
 }
 exDownload(exFilename()+'.xlsx',new Blob([X.write(book,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
}
async function exExportPdf(){
 if(!window.PDFLib)await exLoadScript('/pdf-lib.js');
 const {PDFDocument,StandardFonts,rgb}=window.PDFLib,doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),p=exP();
 const clean=v=>Array.from(String(v??''),c=>{try{font.encodeText(c);return c}catch{return '?'}}).join('');
 let page,y;const left=38,width=766;
 function line(v,size=10,x=left){page.drawText(clean(v),{x,y,size,font,color:rgb(.16,.16,.15)})}
 function next(){page=doc.addPage([842,595]);y=560;line(exData.company+'  /  '+p.name,14);y-=20;line([p.bank,p.year,p.currency,exStatusOf(p)].join('  ·  '),10);y-=26}
 function wrap(v,limit,size){
  let lines=[],row='';for(const word of clean(v).split(/\s+/)){
   if(row&&font.widthOfTextAtSize(row+' '+word,size)>limit){lines.push(row);row=''}
   for(const c of (row?' ':'')+word){if(row&&font.widthOfTextAtSize(row+c,size)>limit){lines.push(row);row=''}row+=c}
  }lines.push(row);return lines;
 }
 for(const [title,rows] of exReports()){
  next();line(title,13);y-=20;
  const widths=title==='Movimentos'?[60,178,82,43,65,43,43,97,120,35]:rows[0].length===2?[235,width-235]:rows[0].map(()=>width/rows[0].length);
  const renderRow=(r,isHead=false)=>{
   const segments=r.map((v,i)=>wrap(v,widths[i]-7,isHead?9:8)),height=Math.max(...segments.map(x=>x.length))*11+6;
   if(y-height<34){next();line(title+' · continuação',11);y-=17;if(!isHead&&title!=='Projeto')renderRow(rows[0],true)}
   let x=left;const top=y;
   for(let i=0;i<segments.length;i++){y=top;for(const t of segments[i]){line(t,isHead?9:8,x);y-=11}x+=widths[i]}y=top-height;
  };
  rows.forEach((r,i)=>renderRow(r,i===0&&title!=='Projeto'));
 }
 doc.getPages().forEach((pg,i)=>pg.drawText((i+1)+' / '+doc.getPageCount(),{x:760,y:16,size:8,font}));
 exDownload(exFilename()+'.pdf',new Blob([await doc.save()],{type:'application/pdf'}));
}
function exPrint(){
 const win=window.open('','_blank');if(!win)throw Error('Permite abrir a janela de impressão.');
 const parts=exReports().map(([name,rows])=>'<h2>'+exEsc(name)+'</h2>'+exTable(rows[0],rows.slice(1).map(row=>row.map(exEsc))));
 win.document.write('<!doctype html><html lang="pt"><meta charset="utf-8"><title>'+exEsc(exFilename())+'</title><style>@page{size:A4 landscape;margin:12mm}body{font:11px system-ui}h1,h2{text-align:center;font-weight:500}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:4px;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}h2{break-after:avoid}thead{display:table-header-group}</style><h1>'+exEsc(exFilename())+'</h1>'+parts.join('')+'</html>');win.document.close();win.focus();win.print();
}
async function exClick(act,id){
 if(exBusy)throw Error('Aguarda a gravação ou pausa a leitura em curso.');
 const p=exP();
 switch(act){
 case 'projects':exClearProject();exTab='projects';exChangeURL();break;
 case 'plan':exTab='plan';exChangeURL();break;
 case 'open':exSelected.clear();exProject=id;exData=await exRequest(exApiPath());exTab='projects';exFilter='pending';exOffset=0;exChangeURL();await exResume();break;
 case 'new':return exModal('Novo projeto',exField('name','Nome do projeto','','text','required maxlength="140"')+exField('bank','Banco','','text','required maxlength="120"')+exSelect('bankAccount','Conta do banco',[['','Predefinição da empresa · '+exData.roles.bank],...exOptions().map(([n,a])=>[n,n+' · '+a.label])],'')+'<div class="grid">'+exField('year','Ano',new Date().getFullYear(),'number','min="1900" max="2199" required')+exField('currency','Moeda','CHF','text','required maxlength="3" pattern="[A-Za-z]{3}"')+'</div>',v=>exSave('new',v),'Criar projeto');
 case 'addAccount':case 'editAccount':{
  const a=exData.accounts[id]||{provisional:true};return exModal(id?'Editar conta':'Criar conta',exField('code','Número da conta',id,'text','required pattern="[0-9]{1,12}" '+(id?'readonly':''))+exField('label','Designação',a.label,'text','required')+exCheckBox('provisional','Conta provisória',a.provisional),v=>exSave('account',{...v,provisional:!!v.provisional,edit:!!id}));
 }
 case 'roles':return exModal('Classificação da empresa',Object.entries(exRoles).map(([k,t])=>exSelect(k,t,exOptions().map(([n,a])=>[n,n+' · '+a.label]),exData.roles[k])).join('')+exField('ownerNames','Nomes do Inhaber que aparecem no extrato (separados por vírgulas)',exData.ownerNames),v=>exSave('roles',{roles:v,ownerNames:v.ownerNames}));
 case 'import':return exImport();
 case 'start':return exAnalyse();
 case 'reclassify':return exAnalyse('reclassify');
 case 'selectPage':{const ids=id.split(',').filter(Boolean);const clear=ids.every(k=>exSelected.has(k));for(const k of ids)if(clear)exSelected.delete(k);else exSelected.add(k);break}
 case 'bulk':{
  const rows=p.rows.filter(r=>exSelected.has(r.id));
  if(!rows.length)throw Error('Seleciona os movimentos a corrigir.');
  if(new Set(rows.map(r=>r.direction)).size!==1||!rows[0].direction)throw Error('Seleciona apenas entradas ou apenas saídas com o sentido identificado.');
  return exModal('Confirmar correção em lote','<p>'+rows.length+' movimento(s) selecionado(s).</p>'+exSelect('account','Conta de contrapartida',[['','Escolher'],...exOptions().filter(([n])=>n!==exBank(exData,p)).map(([n,a])=>[n,n+' · '+a.label])],'')+exTable(['Data','Descrição','Valor'],rows.map(r=>[exDateView(r.date),exEsc(r.description),exMoney(r.cents)])),async v=>{await exSave('bulk',{account:v.account,rows:rows.map(r=>r.id),direction:rows[0].direction});exSelected.clear()},'Confirmar e memorizar');
 }
 case 'bounds':return exModal('Saldos do extrato · '+p.currency,exMoneyInput('opening','Saldo inicial',p.opening)+exMoneyInput('closing','Saldo final',p.closing)+(!p.rows.some(r=>!r.excluded)?exCheckBox('emptyConfirmed','Confirmei que o extrato não tem movimentos.',p.emptyConfirmed):''),v=>exSave('bounds',{opening:exReadNumber(v.opening),closing:exReadNumber(v.closing),emptyConfirmed:!!v.emptyConfirmed}));
 case 'filter':exFilter=id;exOffset=0;break;
 case 'group':exFilter='group';exPairGroup=id;exOffset=0;exRender();exEl('movements').scrollIntoView();return;
 case 'prev':exOffset--;break;
 case 'next':exOffset++;break;
 case 'editRow':return exRowForm(p.rows.find(r=>r.id===id));
 case 'manual':{const [file,pg]=id.split('/');return exRowForm({},file,+pg)}
 case 'evidence':{const [file,pg]=id.split('/'),data=await exRequest(exApiPath('evidence/'+file)+'&page='+pg);return exModal('Texto lido · página '+pg,'<pre>'+exEsc(data.text||'Sem texto reconhecido.')+'</pre>',async()=>{},'Fechar')}
 case 'documentClass':{const [file,page]=id.split('/'),d=p.files[file].pages[page].document;return exModal('Classificar documento',exSelect('account','Conta do plano',[['','Escolher'],...exOptions().filter(([n])=>n!==exBank(exData,p)).map(([n,a])=>[n,n+' · '+a.label])],d.account||''),v=>exSave('documentClass',{file,page,...v}),'Confirmar e memorizar')}
 case 'checkPage':{const [file,pg]=id.split('/');return exModal('Conferir página','<p>Confirma que verificaste a página '+Number(pg)+' no extrato e que todos os seus movimentos estão registados.</p>',()=>exSave('checked',{file,page:+pg}),'Marcar como conferida')}
 case 'keep':await exSave('row',{row:id,keep:true});break;
 case 'restoreRow':await exSave('row',{row:id,excluded:false,keep:false});break;
 case 'exclude':return exModal('Excluir possível duplicado','<p>O movimento fica guardado entre os excluídos e sai dos totais.</p>',()=>exSave('row',{row:id,excluded:true}),'Excluir dos totais');
 case 'finish':{const sum=exSummary(exData,p);if(sum.issues.length)throw Error(sum.issues.join('\n'));return exModal('Concluir projeto','<p>'+sum.groups.length+' combinações Soll/Haben. Diferença bancária · '+exMoney(sum.diff)+' '+exEsc(p.currency)+'.</p>'+(sum.provisional.length?'<p>Contas provisórias utilizadas · '+sum.provisional.join(', ')+'</p><label><span><input required type="checkbox" name="accept"> Confirmo o fecho com estas contas provisórias.</span></label>':''),v=>exSave('finish',{acceptProvisional:!!v.accept}),'Concluir')}
 case 'archive':case 'reopen':await exSave(act);break;
 case 'print':return exPrint();
 case 'pdf':await exExportPdf();exNotice('PDF preparado.');return;
 case 'xlsx':await exExportExcel();exNotice('Excel preparado.');return;
 }
 exRender();
}
document.addEventListener('click',async e=>{
 if(['attachFiles','attachDocs'].includes(e.target.id)){try{localStorage.setItem('express-picker-return',JSON.stringify({path:location.pathname+location.search,time:Date.now()}))}catch{}return}
 const b=e.target.closest('button[data-act]');if(!b)return;
 try{exNotice('');if(b.dataset.act!=='print'&&b.dataset.act!=='attach'&&b.dataset.act!=='import')await exQueue;await exClick(b.dataset.act,b.dataset.id||'')}catch(err){exNotice(err.message,true)}
});
document.addEventListener('input',e=>{if(e.target.id==='planSearch'){exPlanSearch=e.target.value;exEl('planRows').innerHTML=exPlanRows()}});
document.addEventListener('change',async e=>{
 const input=e.target;
 if(input.dataset.selectRow){
  if(input.checked)exSelected.add(input.dataset.selectRow);else exSelected.delete(input.dataset.selectRow);
  const btn=document.querySelector('[data-act="bulk"]');if(btn)btn.textContent='Corrigir seleção ('+exSelected.size+')';return;
 }
 if(['attachFiles','attachDocs'].includes(input.id)){
  const files=Array.from(input.files||[]);input.value='';
  if(!files.length||exBusy)return;
  exBusy=true;input.disabled=true;
  try{await exAttach(files,input.id==='attachDocs'?'support':'statement')}catch(err){exNotice(err.message,true)}finally{exBusy=false;clearPickerReturn();exRender()}
  return;
 }
 if(!input.dataset.side)return;
 const {side,row}=input.dataset,code=input.value.trim();
 if(code&&!exData.accounts[code]){exNotice('A conta '+code+' não existe. Escolhe um número do plano ou cria a conta.',true);input.setAttribute('aria-invalid','true');return}
 try{
  await exSave('row',{row,[side]:code});exNotice('Correção guardada.');
  // Preserve the next cell and its caret while tabbing along the same row.
  const active=document.activeElement;
  if(active?.dataset?.row!==row)exRender();
  else active.addEventListener('blur',()=>setTimeout(()=>{if(!document.activeElement?.dataset?.row&&!exEl('dialog').open)exQueue.then(exRender)},180),{once:true});
 }catch(err){exNotice(err.message,true)}
});
function clearPickerReturn(){try{localStorage.removeItem('express-picker-return')}catch{}}
document.addEventListener('cancel',e=>{if(['attachFiles','attachDocs'].includes(e.target.id))clearPickerReturn()},true);
clearPickerReturn();
const exThemeButtons=document.querySelectorAll('[data-theme-choice]');
function exSetTheme(value){const root=document.documentElement;if(value){root.dataset.theme=value;try{localStorage.setItem('trennlux-express-theme',value)}catch{}}exThemeButtons.forEach(b=>b.setAttribute('aria-checked',String(b.dataset.themeChoice===root.dataset.theme)))}
exThemeButtons.forEach(b=>b.onclick=()=>exSetTheme(b.dataset.themeChoice));exSetTheme();
try{exData=await exRequest(exApiPath());exRender();await exResume()}catch(err){exNotice(err.message,true)}
