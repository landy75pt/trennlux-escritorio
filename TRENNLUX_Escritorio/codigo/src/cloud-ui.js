let sequence=0, busy=false;
async function api(path,options={}){
 const r=await fetch(path,{cache:'no-store',...options});
 if(!r.ok)throw Error(r.status===409?'A ficha foi alterada noutro dispositivo. Atualiza a página e repete a alteração.':r.status===401?'Volta a entrar na tua conta.':'Não foi possível concluir a operação ('+r.status+').');
 return r.json();
}
function showError(e){$('status').textContent=e.message}
async function refresh(id){
 const n=++sequence;
 try{const rows=await api('/api/clients');if(n!==sequence)return;
 clients=rows;client=clients.find(x=>x.id===id)||clients[0];
 if(client){render();return}
 $('name').textContent='Clientes';$('state').textContent='';$('panel').textContent='Adiciona a primeira ficha para começar.';$('nav').innerHTML='';
 }catch(e){showError(e)}
}
async function upload(file){
 if(!(file instanceof File))return file;
 if(file.size>32*1024*1024)throw Error('O limite por ficheiro é 32 MB.');
 const {id}=await api('/api/files',{method:'POST',body:file,headers:{'X-RAV-Write':'1'}});
 return {name:file.name,id};
}
async function save(change,newClient){
 if(busy){showError(Error('Aguarda até a alteração ficar guardada.'));return}
 busy=true;
 try{const c=structuredClone(newClient||client);if(!newClient)change(c);
 for(const d of c.docs){if(d.file instanceof File)d.file=await upload(d.file)}
 for(const a of c.apps){for(const key of ['proof','adFile'])if(a[key] instanceof File)a[key]=await upload(a[key])}
 await api('/api/clients/'+c.id,{method:'PUT',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify(c)});
 $('status').textContent='Guardado online.';await refresh(c.id);
 }catch(e){showError(e)}finally{busy=false}
}
async function downloadFile(file){
 if(!file?.id)return;
 const r=await fetch('/api/files/'+encodeURIComponent(file.id));
 if(!r.ok){showError(Error('Não foi possível abrir este documento.'));return}
 const link=document.createElement('a');link.href=URL.createObjectURL(await r.blob());link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
