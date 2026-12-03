import assert from 'node:assert/strict';
const {default:worker}=await import('../worker/standalone.js');

// Chaves e JWT do Access gerados só para o teste.
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'k1'};
const realFetch=globalThis.fetch;
globalThis.fetch=async u=>String(u)==='https://equipa.cloudflareaccess.com/cdn-cgi/access/certs'?Response.json({keys:[jwk]}):realFetch(u);
const b64=v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url');
async function jwt(claims,kid='k1',key=pair.privateKey){
 const body=b64({alg:'RS256',kid})+'.'+b64({iss:'https://equipa.cloudflareaccess.com',aud:['aud-1'],email:'dono@example.invalid',exp:Date.now()/1000+600,...claims});
 return body+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(body))).toString('base64url');
}
const store=new Map();
const bucket={async get(k){return store.has(k)?{text:async()=>store.get(k),json:async()=>JSON.parse(store.get(k)),etag:'e'}:null},async head(k){return store.has(k)?{}:null},async put(k,v,o={}){if(o.onlyIf?.etagDoesNotMatch==='*'&&store.has(k))return null;store.set(k,v instanceof ReadableStream?await new Response(v).text():String(v));return {etag:'e'}},async delete(k){store.delete(k)},async list(){return {objects:[],truncated:false}}};
const env={BUCKET:bucket,RAV_EXTRA_LOGIN:'paused',ACCESS_TEAM:'equipa',ACCESS_AUD:'aud-1',ALLOWED_EMAILS:'dono@example.invalid',OWNER_ID:'trennlux'};
const origin='https://escritorio.example.invalid';
const call=(path,headers={},e=env)=>worker.fetch(new Request(origin+path,{headers}),e,{waitUntil(){}});

assert.equal((await call('/escritorio')).status,403,'sem JWT');
assert.equal((await call('/escritorio',{'oai-authenticated-user-id':'trennlux'})).status,403,'cabeçalho de identidade forjado');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({})})).status,200,'JWT válido');
assert.equal((await call('/escritorio',{Cookie:'CF_Authorization='+await jwt({})})).status,200,'JWT válido no cookie');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({email:'outro@example.invalid'})})).status,403,'e-mail não autorizado');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({aud:['outra']})})).status,403,'AUD errado');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({exp:Date.now()/1000-10})})).status,403,'expirado');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({iss:'https://outra.cloudflareaccess.com'})})).status,403,'emissor errado');
const other=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign']);
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({},'k1',other.privateKey)})).status,403,'assinatura falsa');
assert.equal((await call('/escritorio',{'Cf-Access-Jwt-Assertion':await jwt({})},{...env,ALLOWED_EMAILS:''})).status,403,'sem lista de e-mails falha fechado');
assert.equal((await call('/scheduled/clients')).status,403,'rotas agendadas exigem o seu token');
assert.equal((await call('/express-worker/next')).status,403,'rotas do processador exigem o seu token');
const api=await call('/escritorio/api',{'Cf-Access-Jwt-Assertion':await jwt({})});
assert.equal(api.status,200);
assert.ok([...store.keys()].every(k=>k.startsWith('trennlux/')),'dados ficam no prefixo fixo');
const gz=(await import('node:zlib')).gzipSync(Buffer.from('dados-ocr'));
store.set('_assets/express/eng.traineddata.gz',gz);
bucket.get=(orig=>async k=>k==='_assets/express/eng.traineddata.gz'?{body:new Blob([gz]).stream()}:orig(k))(bucket.get);
const asset=await call('/escritorio/express/assets/eng.traineddata',{'Cf-Access-Jwt-Assertion':await jwt({})});
assert.equal(await asset.text(),'dados-ocr','recursos grandes vêm do R2');
assert.equal((await call('/escritorio/express/assets/eng.traineddata')).status,403,'recursos também exigem sessão');
const auth={'Cf-Access-Jwt-Assertion':await jwt({})};
assert.equal((await call('/escritorio/importar',auth)).status,200,'página de importação');
const post=(name,body,extra={})=>worker.fetch(new Request(origin+'/escritorio/importar',{method:'POST',headers:{...auth,Origin:origin,'X-RAV-Write':'1','X-Import-Path':encodeURIComponent(name),...extra},body}),env,{waitUntil(){}});
assert.equal((await worker.fetch(new Request(origin+'/escritorio/importar',{method:'POST',headers:{...auth,'X-Import-Path':'files/x'},body:'x'}),env,{})).status,403,'importação exige origem');
assert.equal((await post('../office/state.json','{}')).status,400,'caminhos inválidos recusados');
assert.equal((await (await post('files/abc','um')).json()).result,'gravado');
assert.equal((await (await post('files/abc','outro')).json()).result,'já existia','nunca substitui');
assert.equal(store.get('trennlux/files/abc'),'um');
assert.equal((await worker.fetch(new Request(origin+'/escritorio/importar',{method:'POST',headers:{Origin:origin,'X-RAV-Write':'1','X-Import-Path':'files/y'},body:'x'}),env,{})).status,403,'importar exige sessão do Access');
const sha='a'.repeat(64);
assert.equal((await (await post('express/emp-1/evidence/'+sha+'.json',JSON.stringify({text:'linha lida'}))).json()).result,'gravado','texto lido importado');
assert.equal(store.get('trennlux/express/emp-1/evidence/'+sha),'linha lida');
assert.equal((await (await post('express/emp-1/proj-1/files/f1','pdf')).json()).result,'gravado','extrato importado');
assert.equal(store.get('trennlux/express/emp-1/proj-1/files/f1'),'pdf');
assert.equal((await (await post('payroll/emp-1/files/a1','anexo')).json()).result,'gravado','anexo de ordenados importado');
assert.equal(store.get('trennlux/payroll/companies/emp-1/files/a1'),'anexo');
assert.equal((await (await post('office/photos/'+sha,'foto')).json()).result,'gravado','fotografia importada');
console.log('standalone ok');
