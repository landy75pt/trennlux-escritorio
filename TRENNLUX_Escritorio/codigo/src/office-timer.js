// A single server snapshot owns the office state. Polling must never overtake a write.
let officeWriting=false,timerPending=null,timerFailure=null,timerNotice='';
let timerDescription='',timerDescriptionKey='';
function applyOfficeSnapshot(data){
 state=data.state;rav=data.rav;rev=data.rev;render();
}
async function refresh(){
 if(officeWriting)return;
 const n=++loading,response=await fetch('/escritorio/api',{cache:'no-store'});
 if(!response.ok)throw Error('Não foi possível carregar os dados. Volta a entrar no escritório.');
 const data=await response.json();
 if(n!==loading||officeWriting)return;
 if(state&&data.rev===rev&&JSON.stringify(rav)===JSON.stringify(data.rav))return;
 applyOfficeSnapshot(data);
}
async function change(action,data={}){
 if(officeWriting)throw Error('Há uma alteração a guardar. Aguarda um momento.');
 officeWriting=true;++loading;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 let result,failure;
 try{
  const response=await fetch('/escritorio/api',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({...data,action,rev}),signal:controller.signal});
  result=await response.json();
  if(!response.ok){const error=Error(result.error||'Não foi possível guardar.');error.status=response.status;throw error}
  if(result.state)applyOfficeSnapshot(result);
 }catch(error){failure=error}
 finally{clearTimeout(timeout);officeWriting=false}
 if(failure){if(failure.status===409)await refresh();throw failure}
 if(!result.state)await refresh();
 return result;
}
function elapsed(){const t=state?.timer;return t?t.ms+(t.since===null?0:Math.max(0,Date.now()-t.since)):0}
const localClock=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Zurich',hour:'2-digit',minute:'2-digit'});
function watchTime(value){return value?'<time datetime="'+new Date(value).toISOString()+'" title="'+esc(date(value))+'">'+localClock.format(new Date(value))+'</time>':'—'}
function timerIdentity(timer){return timer?String(timer.id||timer.start)+':'+timer.client:''}
function timerButton(label,action,enabled,primary=false){
 return '<button type="button" data-act="'+action+'"'+(primary?' class="primary"':'')+(!enabled||timerPending?' disabled':'')+'>'+label+'</button>';
}
function clock(){
 const target=$('clock');if(!target||!state)return;
 const selected=screen==='Clientes'?current:'';
 const t=state.timer,last=state.counterCleared||selected?null:state.visits.findLast(v=>v.kind!=='fixed'),paused=t?.since===null;
 const key=timerIdentity(t);
 if(key!==timerDescriptionKey){timerDescriptionKey=key;timerDescription=t?.description||'Atendimento de escritório'}
 if(!t&&!last&&!timerPending&&!timerFailure){
  const label=selected?'Iniciar atendimento':clients().length?'Escolher cliente':'Adicionar cliente';
  target.setAttribute('aria-busy','false');
  target.innerHTML='<div class="timer-idle">'+(selected?'<span>'+esc(client(selected)?.name||'Cliente')+'</span>':'')+'<time aria-label="Duração do atendimento">'+hms(0)+'</time>'+timerButton(label,'start',true,true)+'</div>'+(timerNotice?'<p role="status">'+esc(timerNotice)+'</p>':'');
  return;
 }
 const owner=t?.client||selected||last?.client,name=owner?client(owner)?.name||'Cliente do atendimento':'Seleciona um cliente para começar';
 const pendingLabel={start:'A iniciar…',pause:'A pausar…',resume:'A retomar…',stop:'A terminar…',reset:'A reiniciar…'};
 const status=timerPending?pendingLabel[timerPending.action]:timerFailure?'Por confirmar':t?(paused?'Em pausa':'A contar'):last?'Terminado':'Pronto';
 const statusKey=timerPending?'saving':timerFailure?'error':t?(paused?'paused':'running'):last?'stopped':'idle';
 const duration=timerPending&&['pause','stop','reset'].includes(timerPending.action)?timerPending.frozenMs:t?elapsed():last?.ms||0;
 const buttons=timerButton(paused?'Retomar':'Iniciar',paused?'resume':'start',!t||paused,true)+timerButton('Pausar','pause',!!t&&!paused)+timerButton('Parar','stop',!!t)+timerButton('Reiniciar','reset',!!t||!!last);
 const service=t?'<label class="attendance-description">Serviço<input id="serviceDescription" maxlength="500" value="'+esc(timerDescription)+'"'+(timerPending?' disabled':'')+'></label>':last?'<p class="attendance-service">'+esc(last.description)+'</p>':selected?'':'<p class="attendance-service muted">Escolhe o cliente ao iniciar. O tempo fica guardado no respetivo atendimento.</p>';
 const feedback=timerFailure?'<span class="error">'+esc(timerFailure.message)+'</span>'+timerButton('Tentar novamente','retry-timer',true):esc(timerNotice);
 target.setAttribute('aria-busy',String(!!timerPending));
 target.innerHTML='<div class="attendance-top"><div><span class="eyebrow">'+(t?'Atendimento em curso':last?'Último atendimento':'Novo atendimento')+'</span><strong class="attendance-client">'+esc(name)+'</strong></div><span class="timer-status" data-state="'+statusKey+'">'+status+'</span></div><div class="attendance-body"><div class="timer-readout"><span id="elapsedDisplay" class="elapsed-display" role="timer" aria-live="off" aria-label="Duração do atendimento">'+hms(duration)+'</span><span class="timer-caption">'+(t?(paused?'Tempo em pausa':'Tempo de atendimento'):last?'Duração registada':'Horas · minutos · segundos')+'</span></div><div class="watch-controls">'+buttons+'</div></div>'+service+'<div class="attendance-footer"><p class="watch-times"><span>Início '+watchTime(t?t.start:last?.start)+'</span><span>Fim '+watchTime(t?null:last?.date)+'</span></p>'+(!t&&last?btn('Ver atendimento','open',last.client):'')+'</div><div class="timer-feedback" role="status" aria-live="polite">'+feedback+'</div>';
 if($('serviceDescription'))$('serviceDescription').oninput=e=>{timerDescription=e.target.value};
}
function timerOperationSaved(operation){
 const t=state.timer,data=operation.data;
 if(operation.action==='stop')return state.visits.some(visit=>visit.requestId===data.requestId);
 if(operation.action==='start')return t?.requestId===data.requestId||state.visits.some(v=>v.startRequestId===data.requestId&&v.client===data.client);
 const same=t&&(data.timerId?t.id===data.timerId:t.start===data.timerStart)&&t.client===data.client;
 return Boolean(same&&(operation.action==='pause'?t.since===null:operation.action==='resume'?t.since!==null:false));
}
function timerSuccessLabel(action){return action==='stop'?'Atendimento terminado e guardado.':action==='pause'?'Contagem em pausa.':action==='resume'?'Contagem retomada.':action==='start'?'Atendimento iniciado.':'Contador reiniciado.'}
async function runTimerAction(action,data={},retry=null){
 if(timerPending)return;
 const t=state.timer;
 const operation=retry||{action,frozenMs:elapsed(),data:{...data,requestId:crypto.randomUUID(),...(t&&action!=='start'?{...(t.id?{timerId:t.id}:{}),timerStart:t.start,client:t.client}:{})}};
 if(action==='start'&&!data.client)throw Error('Seleciona o cliente antes de iniciar.');
 timerPending=operation;timerFailure=null;timerNotice='';clock();
 try{
  await change(operation.action,operation.data);
  timerNotice=timerSuccessLabel(operation.action);
 }catch(error){
  // A lost response may follow a successful save. Reconcile before offering a safe retry.
  try{await refresh()}catch{}
  if(timerOperationSaved(operation)){timerNotice=timerSuccessLabel(operation.action)}
  else{
   const message=error.status===422||error.status===409?error.message:'Não foi possível confirmar a operação. Verifica a ligação e tenta novamente.';
   timerFailure={operation,message};throw Error(message);
  }
 }finally{timerPending=null;clock()}
 if(operation.action==='stop'){
  const visit=state.visits.find(v=>v.requestId===operation.data.requestId);
  if(visit)showVisitSummary(visit);
 }
}
// Freesound 575574 by The_Frisbee_of_Peace (CC0).
let coinAudio,coinBuffer;
function prepareCoinSound(){
 try{
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return;
  coinAudio??=new Context();
  return coinAudio.resume().then(()=>coinAudio,()=>null);
 }catch{return null}
}
async function playCoinSound(ready){
 try{
  const audio=await ready;
  if(!audio||audio.state!=='running')return;
  if(!coinBuffer){
   const bytes=Uint8Array.from(atob('__PAYMENT_COINS_MP3__'),ch=>ch.charCodeAt(0));
   coinBuffer=await audio.decodeAudioData(bytes.buffer);
  }
  const source=audio.createBufferSource();
  source.buffer=coinBuffer;source.connect(audio.destination);
  source.onended=()=>source.disconnect();
  source.start();
 }catch{}
}
function showVisitSummary(visit){
 const end=new Date(visit.date),start=new Date(visit.start);
 const pausedMs=Math.max(0,end-start-visit.ms);
 const format=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Zurich',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 $('summaryClient').textContent=visit.billName||client(visit.client)?.name||'';
 $('summaryAmount').textContent=money(visit.cents);
 $('summaryDetails').innerHTML='<div><dt>Início</dt><dd>'+format.format(start)+'</dd></div>'+
  '<div><dt>Fim</dt><dd>'+format.format(end)+'</dd></div>'+
  (pausedMs>0?'<div class="summary-pause"><dt>Pausas descontadas</dt><dd>'+hms(pausedMs)+'</dd></div>':'')+
  '<div><dt>Tempo de atendimento</dt><dd>'+hms(visit.ms)+'</dd></div>';
 const dialog=$('visitSummary'),paidButton=$('summaryPaid'),printButton=$('summaryPrint');
 const error=$('summaryError');
 const envelopes=$('summaryEnvelopes'),letters=$('summaryLetters');
 envelopes.value=visit.envelopes||0;
 letters.value=visit.letters||0;
 const timeCents=visit.timeCents??visit.cents;
 function quantities(){return {envelopes:Number(envelopes.value),letters:Number(letters.value)}}
 function refresh(){
  const q=quantities(),total=timeCents+350*q.envelopes+500*q.letters;
  const valid=[envelopes,letters].every(el=>!el.validity?.badInput&&Number.isSafeInteger(Number(el.value))&&Number(el.value)>=0)&&Number.isSafeInteger(total);
  error.textContent=valid?'':'Indica quantidades inteiras a partir de zero.';
  paidButton.disabled=printButton.disabled=!valid;
  $('summaryAmount').textContent=valid?money(total):'—';
 }
 envelopes.oninput=letters.oninput=refresh;
 refresh();
 paidButton.onclick=async()=>{
  if(paidButton.disabled)return;
  paidButton.disabled=printButton.disabled=envelopes.disabled=letters.disabled=true;
  const sound=prepareCoinSound();
  try{
   await change('finishReceipt',{visit:visit.id,...quantities()});
   const saved=state.visits.find(v=>v.id===visit.id);
   if(!state.payments.some(p=>p.visit===visit.id&&p.id===saved?.receiptId))throw Error('Não foi possível confirmar o recibo. Tenta novamente.');
   void playCoinSound(sound);
   dialog.close();
   timerNotice='';
   await action('tab','Início');
   for(const id of ['summaryClient','summaryAmount','summaryDetails','summaryError','receiptPrintout'])$(id).textContent='';
   paidButton.onclick=printButton.onclick=null;
   $('search')?.focus();
  }catch(e){error.textContent=e.message}
  finally{paidButton.disabled=printButton.disabled=envelopes.disabled=letters.disabled=false}
 };
 printButton.onclick=async()=>{
  const q=quantities();
  if(q.envelopes!==(visit.envelopes||0)||q.letters!==(visit.letters||0)){
   paidButton.disabled=printButton.disabled=envelopes.disabled=letters.disabled=true;
   try{await change('visitMaterials',{visit:visit.id,...q});Object.assign(visit,q)}
   catch(e){error.textContent=e.message;return}
   finally{paidButton.disabled=printButton.disabled=envelopes.disabled=letters.disabled=false}
  }
  $('receiptPrintout').innerHTML='<h1>Resumo do atendimento</h1><p>'+esc(visit.issuer||'TRENNLUX')+'<br>'+esc(visit.address||'')+'</p><h2>'+esc($('summaryClient').textContent)+'</h2><p>'+esc(visit.billAddress||'')+'</p><p>'+esc(visit.description)+'</p><dl>'+$('summaryDetails').innerHTML+'</dl><p>Tempo: '+money(timeCents)+'</p><p>Envelopes: '+q.envelopes+' × CHF 3.50</p><p>Cartas impressas: '+q.letters+' × CHF 5.00</p><strong>Valor a cobrar: '+esc($('summaryAmount').textContent)+'</strong>';
  document.body.classList.add('printing-receipt');
  window.addEventListener('afterprint',()=>{
   document.body.classList.remove('printing-receipt');
   paidButton.focus();
  },{once:true});
  window.print();
 };
 dialog.oncancel=e=>e.preventDefault();
 dialog.showModal();
}
function startAttendance(){
 if(state.timer)return;
 if(screen==='Clientes'&&current&&client(current))return runTimerAction('start',{client:current});
 if(!clients().length){action('tab','Clientes');return action('edit','')}
 if(screen!=='Início')action('tab','Início');
 action('showAll','');
 $('search')?.focus();
}
setInterval(()=>{if(state?.timer?.since!=null&&$('elapsedDisplay')&&!timerPending)$('elapsedDisplay').textContent=hms(elapsed())},250);
/*OFFICE_CLOCK*/
