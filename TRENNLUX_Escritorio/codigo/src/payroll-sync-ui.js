async function payTaskioRequest(company,query='',body){
 const response=await fetch('/escritorio/taskio'+(company?'/'+encodeURIComponent(company):'')+query,{
  method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json','X-RAV-Write':'1'}:{},body:body?JSON.stringify(body):undefined
 });
 if(!response.headers.get('content-type')?.includes('json'))throw Error('O escritório devolveu uma resposta inesperada ('+response.status+'). Atualiza a página.');
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Não foi possível aceder à ligação ao Taskio.');
 return data;
}
async function payResolveTaskio(){
 const tenant=new URLSearchParams(location.search).get('taskio');
 if(!tenant)return null;
 const {companyId}=await payTaskioRequest(null,'?tenant='+encodeURIComponent(tenant));
 if(companyId){
  document.body.classList.add('taskio-payroll');
  if(!document.getElementById('taskio-brand')){
   const header=document.createElement('header');header.id='taskio-brand';
   header.innerHTML='<div><strong>taskio</strong> <span>by Sauberlux</span></div><a href="https://taskio-wdw0.onrender.com/?view=salarios">Voltar ao Taskio</a>';
   document.body.prepend(header);
  }
 }
 return companyId;
}
async function payLinkTaskio(company){
 const info=await payTaskioRequest(company);
 if(!info.connected){
  const response=await fetch('/escritorio/taskio/pair',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({companyId:company})});
  if(response.ok){$('message').textContent='Ligação ao Taskio verificada.';return}
  if(response.status!==404){const d=await response.json().catch(()=>({}));throw Error(d.error||'O escritório não conseguiu concluir a associação ('+response.status+').')}
 }
 const fields=info.connected?'<p class="wide">Empresa associada no Taskio: '+esc(info.tenant)+'</p>'+select('op','Operação',[['rotate','Substituir chave'],['unlink','Desligar empresa']],'rotate'): '';
 modal('Ligação ao Taskio',fields+field('tenant','ID da empresa no Taskio',info.tenant||'','text','autocomplete="off"')+
 field('token','Chave de leitura emitida no Taskio','','password','autocomplete="new-password"'),async values=>{
  await payTaskioRequest(company,'',{action:values.op==='unlink'?'unlink':'link',rev:info.rev,tenant:values.tenant.trim(),token:values.token.trim()});
  $('message').textContent=values.op==='unlink'?'Empresa desligada do Taskio.':'Ligação ao Taskio verificada.';
 });
}
async function payReadTaskio(company,employee,month){
 const data=await payTaskioRequest(company,'?'+new URLSearchParams({employee,period:month}));
 return typeof data.hours==='number'?data:null;
}
async function payImportTaskio(company,employee,month){
 const query='?'+new URLSearchParams({employee,period:month});
 const data=await payTaskioRequest(company,query);
 if(typeof data.hours==='number')return data;
 if(!data.connected)throw Error('Liga primeiro a empresa ao Taskio na ficha da empresa.');
 const list=await payTaskioRequest(company,query+'&select=1');
 if(!list.options.length)throw Error('O Taskio não devolveu funcionários para esta empresa.');
 // Separate dialog so matching is possible inside an open monthly payroll form.
 const dialog=document.createElement('dialog'),form=document.createElement('form');
 form.method='dialog';form.innerHTML='<h2>Associar funcionário do Taskio</h2>'+select('person','Funcionário',[['','Escolher…'],...list.options.map(p=>[p.id,p.name])],'')+'<div class="actions"><button value="ok" class="primary">Associar</button><button type="button">Cancelar</button></div>';
 form.querySelector('button[type=button]').onclick=()=>dialog.close();
 dialog.append(form);document.body.append(dialog);
 const chosen=await new Promise(resolve=>{dialog.onclose=()=>resolve(dialog.returnValue==='ok'?form.elements.person.value:null);dialog.showModal()});dialog.remove();
 if(!chosen)return null;
 await payTaskioRequest(company,'',{action:'map',remoteId:chosen,employeeId:employee,period:month,rev:list.rev});
 return payReadTaskio(company,employee,month);
}
