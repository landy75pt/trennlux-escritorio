// Entrada para alojamento próprio na Cloudflare (fora do ChatGPT Sites).
// A identidade passa a vir do Cloudflare Access: o pedido só chega à aplicação
// com um JWT válido do Access, assinado pela equipa configurada, para a
// aplicação certa (AUD) e de um e-mail autorizado. Sem isso, nada passa.
// As rotas /express-worker/ e /scheduled/ continuam protegidas pelos seus
// próprios tokens (EXPRESS_WORKER_HASH e RAV_SCHEDULE_HASH).
const accessKeys={team:'',at:0,keys:new Map()};
const b64url=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
async function accessKey(team,kid){
 if(accessKeys.team!==team||Date.now()-accessKeys.at>3600000||!accessKeys.keys.has(kid)){
  const r=await fetch('https://'+team+'.cloudflareaccess.com/cdn-cgi/access/certs');
  if(!r.ok)throw Error('certs '+r.status);
  const keys=new Map();
  for(const jwk of (await r.json()).keys||[])if(jwk.kty==='RSA'&&jwk.kid)keys.set(jwk.kid,await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']));
  Object.assign(accessKeys,{team,at:Date.now(),keys});
 }
 return accessKeys.keys.get(kid);
}
async function accessIdentity(req,env){
 const team=String(env.ACCESS_TEAM||'').trim(),aud=String(env.ACCESS_AUD||'').trim();
 const allowed=String(env.ALLOWED_EMAILS||'').toLowerCase().split(/[,\s]+/).filter(Boolean);
 if(!/^[a-z0-9-]{1,63}$/.test(team)||!aud||!allowed.length)return null;
 const token=req.headers.get('Cf-Access-Jwt-Assertion')||(req.headers.get('Cookie')||'').match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1]||'';
 const parts=token.split('.');if(parts.length!==3)return null;
 try{
  const header=JSON.parse(new TextDecoder().decode(b64url(parts[0]))),claims=JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  if(header.alg!=='RS256')return null;
  const key=await accessKey(team,header.kid);if(!key)return null;
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64url(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))return null;
  const now=Date.now()/1000,auds=[].concat(claims.aud||[]);
  if(claims.iss!=='https://'+team+'.cloudflareaccess.com'||!auds.includes(aud)||!(claims.exp>now)||(claims.nbf&&claims.nbf>now+60))return null;
  const email=String(claims.email||'').toLowerCase();
  return allowed.includes(email)?email:null;
 }catch{return null}
}
async function r2Asset(env,key,type,gzip){
 const obj=await env.BUCKET.get(key);
 if(!obj)return new Response('{}',{status:404,headers:{'Content-Type':'application/json'}});
 return new Response(gzip?obj.body.pipeThrough(new DecompressionStream('gzip')):obj.body,{headers:{'Content-Type':type,'Cache-Control':'private,max-age=86400','X-Content-Type-Options':'nosniff'}});
}
// Automações (tarefas agendadas do Claude): entram só com a chave própria,
// gerada pelo titular em /escritorio/automacao. Guarda-se apenas o SHA-256.
const automationKey='_automation/token-sha256';
const sha256hex=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function automationRoute(req,env,ctx,headers){
 const token=req.headers.get('X-Trennlux-Token')||'',stored=await env.BUCKET.get(automationKey);
 const expected=stored?await stored.text():'';
 if(!/^[a-f0-9]{64}$/.test(token)||!expected||await sha256hex(token)!==expected)return Response.json({},{status:403});
 // As rotas antigas validam uma prova própria: deriva-se aqui, por pedido, a partir da chave.
 const proof=await sha256hex('trennlux-automation/v1:'+token),hash=await sha256hex(proof);
 headers.delete('X-Trennlux-Token');headers.set('X-Express-Worker',proof);headers.set('X-RAV-Schedule',proof);
 return trennluxApp.fetch(new Request(req,{headers}),{...env,EXPRESS_WORKER_HASH:hash,RAV_SCHEDULE_HASH:hash},ctx);
}
async function automationKeyRoute(req,env,url){
 if(req.method==='POST'){
  if(req.headers.get('Origin')!==url.origin||req.headers.get('X-RAV-Write')!=='1')return Response.json({},{status:403});
  const token=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
  await env.BUCKET.put(automationKey,await sha256hex(token));
  return Response.json({token},{headers:{'Cache-Control':'no-store'}});
 }
 const active=!!await env.BUCKET.head(automationKey);
 return new Response(automationPage.replace('__STATE__',active?'Já existe uma chave ativa. Gerar outra desliga a anterior.':'Ainda não existe chave.'),{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}});
}
const automationPage=`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chave das automações · TRENNLUX</title>
<style>*{box-sizing:border-box}body{font:17px/1.5 -apple-system,system-ui;background:#f6f2ec;color:#221d17;max-width:620px;margin:0 auto;padding:24px 18px}.card{background:#fff;border:1px solid #e7dfd3;border-radius:16px;padding:18px;margin:14px 0}
.btn{display:block;width:100%;font:inherit;font-weight:700;padding:14px;border-radius:14px;border:1px solid #b8821f;background:linear-gradient(180deg,#f3c75a,#e0a93a);color:#28231c;margin-top:10px}.muted{color:#736a5f;font-size:15px}.ok{color:#2e7d32;font-weight:600}</style>
<h1>Chave das automações</h1><div class="card"><p>Esta chave deixa as tarefas automáticas (leitura dos extratos e pesquisas RAV) entrar no programa. Só serve para isso.</p><p class="muted">__STATE__</p>
<button class="btn" id="gen">Gerar a chave</button><div id="box" hidden><input id="tok" readonly style="width:100%;font:15px ui-monospace,monospace;padding:12px;border:1px solid #e7dfd3;border-radius:12px;margin-top:12px"><button class="btn" id="copy">Copiar a chave</button></div><p id="done" class="ok" hidden>Chave copiada. Volta à conversa com o Claude e cola-a no formulário seguro.</p></div>
<script>const $=id=>document.getElementById(id);$('gen').onclick=async()=>{$('gen').disabled=true;const r=await fetch(location.pathname,{method:'POST',headers:{'X-RAV-Write':'1'}});const {token}=await r.json();$('tok').value=token;$('box').hidden=false;$('gen').hidden=true};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('tok').value)}catch{$('tok').select();document.execCommand('copy')}$('done').hidden=false};</script></html>`;
export default {async fetch(req,env,ctx){
 const url=new URL(req.url);
 // Nunca aceitar cabeçalhos de identidade vindos de fora.
 const headers=new Headers(req.headers);
 for(const name of [...headers.keys()])if(name.startsWith('oai-'))headers.delete(name);
 if(url.pathname.startsWith('/express-worker/')||url.pathname.startsWith('/scheduled/'))return automationRoute(req,env,ctx,headers);
 const email=await accessIdentity(req,env);
 if(!email)return new Response('Acesso reservado. Entra pelo endereço do TRENNLUX Escritório com o teu e-mail autorizado.',{status:403,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
 if(url.pathname==='/signin-with-chatgpt')return Response.redirect(url.origin+'/escritorio',302);
 if(req.method==='GET'){
  const name=url.pathname.match(/^\/escritorio\/express\/assets\/([\w.-]+)$/)?.[1];
  if(name&&standaloneAssets.includes(name))return r2Asset(env,'_assets/express/'+name+'.gz',name.endsWith('.wasm')?'application/wasm':name.endsWith('.traineddata')?'application/octet-stream':'application/javascript',true);
  if(url.pathname==='/escritorio/heic-1.6.7.js')return r2Asset(env,'_assets/heic-1.6.7.js','application/javascript',false);
 }
 if(url.pathname==='/escritorio/automacao')return automationKeyRoute(req,env,url);
 if(url.pathname==='/escritorio/mudanca'&&req.method==='GET')return moveRoute();
 if(url.pathname==='/escritorio/importar')return importRoute(req,env,url,encodeURIComponent(String(env.OWNER_ID||'trennlux'))+'/');
 headers.set('oai-authenticated-user-id',String(env.OWNER_ID||'trennlux'));
 headers.set('oai-authenticated-user-email',email);
 return trennluxApp.fetch(new Request(req,{headers}),env,ctx);
}};
