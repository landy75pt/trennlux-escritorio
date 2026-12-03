const mailAddress=/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
function mailBase64(bytes){
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(raw);
}
function mailLines(bytes){return mailBase64(bytes).match(/.{1,76}/g)?.join('\r\n')||''}
async function mailConfig(env,bucket,prefix,save){
 const key=prefix+'mail-settings/central',row=!save&&await bucket.get(key);
 if(!save&&!row)return {from:env.RAV_MAIL_FROM||'',apiKey:env.RAV_MAIL_API_KEY||''};
 if(!env.RAV_RELAY_TOKEN)throw Error('Chave de proteção do serviço indisponível.');
 const material=await crypto.subtle.digest('SHA-256',encoder.encode('rav-mail-settings/v1/'+env.RAV_RELAY_TOKEN));
 const cipher=await crypto.subtle.importKey('raw',material,'AES-GCM',false,['encrypt','decrypt']);
 if(save){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const raw=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(prefix)},cipher,encoder.encode(save.apiKey));
  await bucket.put(key,JSON.stringify({from:save.from,iv:mailBase64(iv),sealed:mailBase64(new Uint8Array(raw))}));
  return save;
 }
 const data=await row.json(),bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(data.iv),additionalData:encoder.encode(prefix)},cipher,bytes(data.sealed));
 return {from:data.from,apiKey:new TextDecoder().decode(raw)};
}
async function checkMailKey(cfg){
 const unavailable={configured:false,status:'Não foi possível verificar a ligação ao SMTP2GO.'};
 if(!cfg.apiKey)return {configured:false,status:'Aguarda a ligação da conta SMTP2GO do escritório.'};
 try{
  const r=await fetch('https://eu-api.smtp2go.com/v3/api_keys/permissions',{method:'POST',redirect:'manual',headers:{'X-Smtp2go-Api-Key':cfg.apiKey,'Content-Type':'application/json'},body:'{}'});
  const raw=await r.text();let data;try{data=JSON.parse(raw).data}catch{}
  if(!data)return {...unavailable,status:unavailable.status+' HTTP '+r.status+'.'};
  if(r.ok&&Array.isArray(data)){
   if(data.includes('/email/mime'))return {configured:true,status:'Chave reconhecida pelo SMTP2GO e autorizada para envio.'};
   return {configured:false,status:'Chave reconhecida. Falta a permissão email/mime para enviar candidaturas.'};
  }
  if(r.status===401||/matching.*api_key.*not found|invalid.*api.key|correct format/i.test(String(data?.error)))return {configured:false,status:'O SMTP2GO não reconhece a chave do escritório.'};
  const reason=String(data?.error||data?.error_code||'Resposta inesperada').replaceAll(cfg.apiKey,'[chave]').replace(/api-[A-Za-z0-9_-]{10,}/g,'[chave]').slice(0,280);
  return {...unavailable,status:unavailable.status+' HTTP '+r.status+' · '+reason};
 }catch(error){return {...unavailable,status:'Ligação europeia indisponível: '+String(error?.message||'erro de rede').replaceAll(cfg.apiKey,'[chave]').slice(0,160)}}
}
async function mailSettings(req,env,bucket,prefix){
 if(req.method==='POST'){
  const b=await req.json();
  if(!mailAddress.test(b.from||'')||typeof b.apiKey!=='string'||!/^api-[A-Za-z0-9_-]{12,128}$/.test(b.apiKey))return json({error:'Confirma o remetente verificado e a chave de envio SMTP2GO.'},422);
  const verified=await checkMailKey(b);if(!verified.configured)return json({error:verified.status},422);
  await mailConfig(env,bucket,prefix,{from:b.from,apiKey:b.apiKey});return json({saved:true,...verified});
 }
 if(req.method!=='GET')return json({},405);
 const cfg=await mailConfig(env,bucket,prefix);return json({from:cfg.from,...await checkMailKey(cfg)});
}
function scheduledMailReady(a){
 return scheduledMailMissing(a).length===0;
}
function scheduledMailMissing(a){
 const missing=[];
 if(!a.docs?.length)missing.push('selecionar anexos');
 if(!mailAddress.test(a.contactEmail||''))missing.push('confirmar e-mail de candidatura');
 if(a.kind==='spontaneous'){if(!a.spontaneousContactSource)missing.push('confirmar canal para espontâneas')}
 else if(!a.originalVerified||!a.adFile)missing.push('arquivar anúncio original');
 return missing;
}
async function sendMail(req,env,bucket,prefix,id){
 const legacy=req.legacyTest===true,cfg=legacy?{}:await mailConfig(env,bucket,prefix);
 if(legacy?(!env.GMX_RELAY_URL||!env.RAV_RELAY_TOKEN):(!cfg.apiKey||!mailAddress.test(cfg.from)))return json({error:'Falta ativar o remetente central do escritório.'},503);
 const data=await req.json(),entry=await bucket.get(prefix+'clients/'+id);
 if(!entry)return json({},404);
 const c=await entry.json();
 if(c.deleted)return json({},404);
 const a=c.apps.find(x=>x.id===data.appId);
 if(!a||!c.active||a.proof||a.sentDate||!idOK(a.id))return json({error:'Candidatura indisponível ou já enviada.'},409);
 const reply=(c.profile?.email||c.gmxAddress||'').trim(),from=legacy?reply:cfg.from;
 const to=req.scheduled?a.contactEmail:data.to,subject=a.kind==='spontaneous'?'Spontane Bewerbung':data.subject,body=data.body;
 if(req.scheduled&&!scheduledMailReady(a))return json({error:'Falta o anúncio verificado ou os anexos da candidatura.'},422);
 if(!mailAddress.test(reply)||!mailAddress.test(to)||!c.name?.trim()||
    typeof subject!=='string'||!subject.trim()||subject.length>160||typeof body!=='string'||!body.trim()||body.length>30000||
    (legacy&&(!data.password||typeof data.password!=='string')))return json({error:'Confirma o nome e o e-mail do cliente, o destinatário, o assunto e a mensagem.'},400);
 const key=prefix+'mail/'+id+'/'+a.id, prior=await bucket.get(key);
 async function finish(result){
  const latest=await bucket.get(prefix+'clients/'+id),updated=await latest.json();
  if(updated.deleted)return json({},409);
  const item=updated.apps.find(x=>x.id===a.id);if(!item)return json({},409);
  Object.assign(item,result);updated.rev=latest.etag;
  if(!await write(bucket,prefix+'clients/'+id,updated))return json({error:'Envio aceite. Atualiza e volta a consultar o registo.'},409);
  return json({ok:true});
 }
 if(prior){const state=await prior.json();return state.result?finish(state.result):json({error:'Envio em verificação. Confirma a receção antes de registar um comprovativo.'},409)}
 for(const other of c.apps){
  if(other.id!==a.id&&overlaps(other,a)&&(other.proof||other.sentDate||await bucket.head(prefix+'mail/'+id+'/'+other.id)))return json({error:'Esta candidatura repetiria um contacto anterior.'},409);
 }
 const mid=crypto.randomUUID(),boundary='rav-'+mid;
 const parts=['From: =?UTF-8?B?'+mailBase64(encoder.encode(mailDisplayName(c.name)))+'?= <'+from+'>','Reply-To: '+reply,'To: '+to,'Date: '+new Date().toUTCString(),'Message-ID: <'+mid+'@'+from.split('@')[1]+'>','Subject: =?UTF-8?B?'+mailBase64(encoder.encode(subject))+'?=','MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',mailLines(encoder.encode(req.scheduled?body.trim()+'\r\n\r\n'+mailDisplayName(c.name):body))];
 let total=0;
 for(const docId of a.docs||[]){
  const doc=c.docs.find(d=>d.id===docId),file=doc?.file?.id&&await bucket.get(prefix+'files/'+doc.file.id);
  if(!file)return json({error:'Falta um dos anexos selecionados.'},400);
  total+=file.size;if(total>12*1024*1024)return json({error:'O envio suporta até 12 MB de anexos.'},413);
  const name=encodeURIComponent(doc.file.name).replace(/'/g,'%27');
  parts.push('--'+boundary,'Content-Type: application/octet-stream',"Content-Disposition: attachment; filename*=UTF-8''"+name,'Content-Transfer-Encoding: base64','',mailLines(new Uint8Array(await file.arrayBuffer())));
 }
 parts.push('--'+boundary+'--');
 const message=parts.join('\r\n'),proof={id:mid,name:'Candidatura-'+mid+'.eml'};
 await bucket.put(prefix+'files/'+mid,message);
 const lock=await bucket.put(key,JSON.stringify({state:'pending'}),{onlyIf:{etagDoesNotMatch:'*'}});
 if(!lock)return json({error:'Já existe uma tentativa de envio.'},409);
 let response, upstreamStatus;
 try{
  if(legacy){
   const r=await fetch(env.GMX_RELAY_URL,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.RAV_RELAY_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({from,to,password:data.password,message})});
   upstreamStatus=r.status;if(r.ok)response=await r.json();
  }else{
   const r=await fetch('https://eu-api.smtp2go.com/v3/email/mime',{method:'POST',redirect:'manual',headers:{'X-Smtp2go-Api-Key':cfg.apiKey,'Content-Type':'application/json'},body:JSON.stringify({mime_email:mailBase64(encoder.encode(message)),fastaccept:false})});
   upstreamStatus=r.status;
   const payload=await r.json(),out=payload?.data;
   if(r.ok&&out?.succeeded===1&&out.failed===0)response={state:'accepted',receipt:out.email_id||payload.request_id};
   else if(out?.failed===1||out?.error_code||[400,401,403,422].includes(r.status))response={state:'rejected',code:String(out?.error_code||'').replace(/[^a-z0-9_.-]/gi,'').slice(0,80)};
  }
 }catch{}
 if(response?.state==='rejected'||[400,401,403,422].includes(upstreamStatus)){await bucket.delete(key);return json({error:'O serviço de envio recusou o pedido. '+(response?.code||'Confirma o remetente e o destinatário.')},422)}
 if(response?.state!=='accepted')return json({error:'Sem confirmação de envio. Verifica a receção antes de repetir.'},409);
 const result={sentDate:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),proof,channel:'E-mail',mailFrom:from,mailTo:to,mailReplyTo:reply,providerReceipt:response.receipt||null};
 await bucket.put(key,JSON.stringify({result}));
 return finish(result);
}
