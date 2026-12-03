// A device registers its public key inside an authenticated session.
const decode64 = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
const validCredentialId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,1400}$/.test(value);
async function checkCeremony(body, expected, type, url) {
 const raw = decode64(body.client), client = JSON.parse(new TextDecoder().decode(raw));
 if(client.type!==type || client.origin!==url.origin || client.crossOrigin || client.challenge!==expected) return false;
 const auth=decode64(body.auth);
 const rpHash=hex(await crypto.subtle.digest('SHA-256',encoder.encode(url.hostname)));
 return auth.length>=37 && hex(auth.slice(0,32))===rpHash && (auth[32]&5)===5;
}
// WebAuthn uses DER signatures. WebCrypto accepts two fixed-width integers.
function signatureBytes(value){
 const der=decode64(value), out=new Uint8Array(64);
 if(der[0]!==48 || der[1]!==der.length-2)throw Error('signature');
 let pos=2;
 for(const offset of [0,32]){
  if(der[pos++]!==2)throw Error('signature');
  const len=der[pos++];let n=der.slice(pos,pos+len);pos+=len;
  if(n.length!==len||!len||(n[0]&128))throw Error('signature');
  if(n[0]===0)n=n.slice(1);
  if(n.length>32)throw Error('signature');
  out.set(n,offset+32-n.length);
 }
 if(pos!==der.length)throw Error('signature');return out;
}
async function passkeyRoute(req,bucket,prefix,path,authenticated,sessionHash,issue){
 if(req.method!=='POST')return json({},405);
 const url=new URL(req.url), enroll=path.startsWith('/auth/device/register');
 if(enroll&&!authenticated)return json({},401);
 const body=await req.json(),keys=prefix+'auth/device/';
 if(!enroll&&!validCredentialId(body.id))return json({},400);
 const key=enroll?sessionHash+'/enrol':keys+body.id;
 const record=await bucket.get(key);
 if(!enroll&&!record)return json({},401);
 if(path.endsWith('/options')){
  const challenge=randomHex(32);
  const state=enroll?{}:await record.json();
  const saved=await bucket.put(key,JSON.stringify({...state,challenge,expires:Date.now()+120000}),record?{onlyIf:{etagMatches:record.etag}}:{onlyIf:{etagDoesNotMatch:'*'}});
  return saved?json({challenge}):json({},409);
 }
 if(!record||!validCredentialId(body.id))return json({},401);
 const state=await record.json();
 if(!state.challenge||state.expires<Date.now())return json({},401);
 try{
  if(!await checkCeremony(body,state.challenge,enroll?'webauthn.create':'webauthn.get',url))return json({},401);
  const publicKey=await crypto.subtle.importKey('spki',decode64(enroll?body.publicKey:state.publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  if(!enroll){
   const auth=decode64(body.auth), signed=new Uint8Array(auth.length+32);
   signed.set(auth);signed.set(new Uint8Array(await crypto.subtle.digest('SHA-256',decode64(body.client))),auth.length);
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,signatureBytes(body.signature),signed))return json({},401);
  }
 }catch{return json({},400)}
 const consumed=await bucket.put(key,JSON.stringify(enroll?{}:{publicKey:state.publicKey}),{onlyIf:{etagMatches:record.etag}});
 if(!consumed)return json({},409);
 if(!enroll)return issue();
 const saved=await bucket.put(keys+body.id,JSON.stringify({publicKey:body.publicKey}),{onlyIf:{etagDoesNotMatch:'*'}});
 return json({},saved?200:409);
}
function deviceClient(){
 const btn=document.querySelector('#deviceKey'),storeKey='rav-device-key';
 if(!btn||!window.PublicKeyCredential)return;
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const register=btn.dataset.action==='register',id=localStorage.getItem(storeKey);
 if(register?!!id:!id)return;
 PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(ok=>btn.hidden=!ok).catch(()=>{});
 btn.onclick=async()=>{
  btn.disabled=true;
  const post=async(suffix,data)=>{
   const res=await fetch('/auth/device/'+(register?'register':'login')+suffix,{method:'POST',headers:{'Content-Type':'application/json','X-RAV-Write':'1'},body:JSON.stringify(data)});
   if(!res.ok)throw Error();return res.json();
  };
  try{
   const {challenge}=await post('/options',{id});
   const options={challenge:decode(challenge),timeout:90000};
   let credential;
   if(register){
    credential=await navigator.credentials.create({publicKey:{...options,rp:{name:'RAV Assist'},user:{id:crypto.getRandomValues(new Uint8Array(32)),name:'RAV Assist',displayName:'RAV Assist'},pubKeyCredParams:[{type:'public-key',alg:-7}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required'},attestation:'none'}});
   }else{
    credential=await navigator.credentials.get({publicKey:{...options,userVerification:'required',allowCredentials:[{type:'public-key',id:decode(id)}]}});
   }
   const r=credential.response,data={id:credential.id,client:encode(r.clientDataJSON),auth:encode(register?r.getAuthenticatorData():r.authenticatorData)};
   if(register)data.publicKey=encode(r.getPublicKey());else data.signature=encode(r.signature);
   await post('',data);
   if(register){localStorage.setItem(storeKey,credential.id);btn.hidden=true;document.getElementById('status').textContent='Entrada com Face ID ativada neste dispositivo.'}
   else location.reload();
  }catch{document.querySelector(register?'#status':'[role=status]').textContent='Entrada com Face ID por concluir. Podes voltar a tentar.'}
  finally{btn.disabled=false}
 };
}
