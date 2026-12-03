const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const randomHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const cookie='__Host-rav_session';
const eightHours=8*60*60*1000;
async function digest(password,salt){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256));
}
function same(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
function sessionResponse(value){
 return new Response('{}',{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Set-Cookie':cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(value?'':'; Max-Age=0')}});
}
function gatePage(setup){
 const title=setup?'Criar palavra-passe':'Entrar no Escritório';
 const auto=setup?'new-password':'current-password';
 const repeat=setup?'<label>Confirmar palavra-passe<input id="repeat" type="password" required autocomplete="new-password"></label>':'';
 return new Response(`<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="apple-touch-icon" href="/icon.png"><title>${title} · TRENNLUX Escritório</title><style>*{box-sizing:border-box}body{margin:0;background:#f8f6f1;color:#28241d;font:16px/1.55 system-ui}header{background:#231f18;color:#efba50;padding:20px 6vw;font-weight:700}main{max-width:420px;margin:10vh auto;padding:24px}label{display:block;margin:16px 0}input,button{display:block;width:100%;border-radius:8px;padding:12px;font:inherit}input{margin-top:4px;border:1px solid #978e7c}button{background:#292419;color:white;border:0;cursor:pointer}[hidden]{display:none!important}p{color:#514638}</style><header>TRENNLUX · Escritório</header><main><h1>${title}</h1><form><label>Palavra-passe<input id="password" name="password" type="password" required maxlength="256" autocomplete="${auto}" ${setup?'minlength="12"':''}></label>${setup?'<small>Usa pelo menos 12 caracteres.</small>':''}${repeat}<button>${setup?'Guardar e entrar':'Entrar'}</button><p role="status"></p></form>${setup?'':'<button hidden id="deviceKey" data-action="login">Entrar com Face ID</button>'}</main><script>(${deviceClient.toString()})();if(location.search==='?teste=gmx')sessionStorage.setItem('rav-test-gmx','1');const f=document.querySelector('form'),msg=f.querySelector('p');f.onsubmit=async e=>{e.preventDefault();const pw=f.elements.password.value,again=document.getElementById('repeat');if(again&&pw!==again.value){msg.textContent='As palavras-passe são diferentes.';return}f.querySelector('button').disabled=true;try{const r=await fetch('/auth/${setup?'setup':'login'}',{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify({password:pw})});if(r.ok||r.status===409){location.reload();return}msg.textContent=r.status===429?'Aguarda 15 minutos antes de voltar a tentar.':r.status===401?'Palavra-passe incorreta.':'Não foi possível concluir. Tenta novamente.'}catch{msg.textContent='Verifica a ligação à internet.'}finally{f.querySelector('button').disabled=false}}</script></html>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store'}});
}
async function passwordGate(req,bucket,prefix,path){
 if(path==='/icon.png'||path==='/manifest.webmanifest')return;
 const key=prefix+'auth/password';
 const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-rav_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 const sessionKey=async t=>prefix+'auth/session/'+hex(await crypto.subtle.digest('SHA-256',encoder.encode(t)));
 const issue=async()=>{const fresh=randomHex(32);await bucket.put(await sessionKey(fresh),String(Date.now()+eightHours));return sessionResponse(fresh)};
 if(path.startsWith('/auth/device/')){
  const k=token?await sessionKey(token):'', current=k&&await bucket.get(k);
  return passkeyRoute(req,bucket,prefix,path,current&&Number(await current.text())>Date.now(),k,issue);
 }
 if(path==='/auth/logout'&&req.method==='POST'){
  if(token)await bucket.delete(await sessionKey(token));return sessionResponse('');
 }
 if((path==='/auth/setup'||path==='/auth/login')&&req.method==='POST'){
  if(Number(req.headers.get('content-length'))>4096)return json({},400);
  const {password}=await req.json();if(typeof password!=='string'||!password.length||password.length>256)return json({},400);
  const obj=await bucket.get(key);
  if(path==='/auth/setup'){
   if(obj)return json({},409);
   if(password.length<12)return json({},400);
   const salt=randomHex(16),hash=await digest(password,salt);
   if(!await bucket.put(key,JSON.stringify({salt,hash,count:0,until:0}),{onlyIf:{etagDoesNotMatch:'*'}}))return json({},409);
  }else{
   if(!obj)return json({},401);
   const cred=await obj.json(),now=Date.now();
   if(cred.until<=now){cred.count=0;cred.until=now+900000}
   if(cred.count>=5)return json({},429);
   cred.count++;
   const reserved=await bucket.put(key,JSON.stringify(cred),{onlyIf:{etagMatches:obj.etag}});
   if(!reserved)return json({},429);
   if(!same(await digest(password,cred.salt),cred.hash))return json({},401);
   await bucket.put(key,JSON.stringify({...cred,count:0,until:0}),{onlyIf:{etagMatches:reserved.etag}});
  }
  return issue();
 }
 if(token){const k=await sessionKey(token),s=await bucket.get(k);if(s){if(Number(await s.text())>Date.now())return;await bucket.delete(k)}}
 if((path==='/escritorio'||path==='/escritorio/rav'||exIsPage(path))&&req.method==='GET')return gatePage(!(await bucket.head(key)));
 return json({},401)
}
