// Servidor local de teste: Worker real + R2 simulado + Cloudflare Access simulado.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
const worker=(await import(process.argv[2]||new URL('../../cloudflare/standalone.js',import.meta.url).href)).default;

class Obj{constructor(key,bytes,etag,meta){this.key=key;this.bytes=bytes;this.etag=etag;this.httpEtag='"'+etag+'"';this.size=bytes.length;this.customMetadata=meta||{};this.uploaded=new Date()}
 get body(){const b=this.bytes;return new ReadableStream({start(c){c.enqueue(b);c.close()}})}
 async text(){return new TextDecoder().decode(this.bytes)} async json(){return JSON.parse(await this.text())} async arrayBuffer(){return this.bytes.buffer.slice(this.bytes.byteOffset,this.bytes.byteOffset+this.bytes.byteLength)}}
class R2{constructor(){this.m=new Map();this.n=0}
 async get(k){return this.m.get(k)||null} async head(k){const o=this.m.get(k);return o?Object.assign(Object.create(Obj.prototype),{...o,bytes:o.bytes}):null}
 async put(k,v,opt={}){const cur=this.m.get(k),c=opt.onlyIf;
  if(c?.etagMatches&&(!cur||cur.etag!==c.etagMatches))return null;
  if(c?.etagDoesNotMatch==='*'&&cur)return null;
  let bytes;if(typeof v==='string')bytes=new TextEncoder().encode(v);else if(v instanceof Uint8Array)bytes=v;else if(v instanceof ArrayBuffer)bytes=new Uint8Array(v);else if(v?.getReader)bytes=new Uint8Array(await new Response(v).arrayBuffer());else bytes=new TextEncoder().encode(String(v));
  const o=new Obj(k,bytes,'e'+(++this.n),opt.customMetadata);this.m.set(k,o);return o}
 async delete(k){this.m.delete(k)}
 async list({prefix='',delimiter,cursor}={}){const objects=[],dp=new Set();
  for(const k of [...this.m.keys()].sort()){if(!k.startsWith(prefix))continue;const rest=k.slice(prefix.length);
   if(delimiter&&rest.includes(delimiter)){dp.add(prefix+rest.slice(0,rest.indexOf(delimiter)+1));continue}objects.push(this.m.get(k))}
  return {objects,delimitedPrefixes:[...dp],truncated:false}}}

// Access simulado
const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'k1',alg:'RS256',use:'sig'};
const team='trennlux',aud='aud123';
const realFetch=globalThis.fetch;
globalThis.fetch=async(u,o)=>{const s=String(u?.url||u);if(s==='https://'+team+'.cloudflareaccess.com/cdn-cgi/access/certs')return Response.json({keys:[jwk]});throw Error('Pedido externo bloqueado no teste: '+s)};
const b64=x=>Buffer.from(x).toString('base64url');
export function token(email){const h=b64(JSON.stringify({alg:'RS256',kid:'k1'})),c=b64(JSON.stringify({aud:[aud],email,iss:'https://'+team+'.cloudflareaccess.com',exp:Math.floor(Date.now()/1000)+3600}));
 return h+'.'+c+'.'+crypto.sign('sha256',Buffer.from(h+'.'+c),privateKey).toString('base64url')}

const bucket=new R2(),OWNER='trennlux',P=OWNER+'/';
const env={BUCKET:bucket,ACCESS_TEAM:team,ACCESS_AUD:aud,ALLOWED_EMAILS:'carlos@escritorio.test',OWNER_ID:OWNER,RAV_EXTRA_LOGIN:'paused'};
// Dados iniciais: a empresa da Marisa criada como no escritório (cliente + ficha da empresa), e outra empresa.
const MARISA='kosmetik-marisa-1',OUTRA='trennlux-gmbh-1';
await bucket.put(P+'office/state.json',JSON.stringify({clients:{[OUTRA]:{id:OUTRA,name:'Trennlux GmbH',town:'Zürich'}},documents:[]}));
await bucket.put(P+'payroll/companies/'+OUTRA+'/state.json','{}');

const pending=[];
const server=http.createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c);
 const url='http://127.0.0.1:'+server.address().port+req.url;
 const h=new Headers();for(const [k,v] of Object.entries(req.headers))h.set(k,Array.isArray(v)?v.join(', '):v);
 const r=new Request(url,{method:req.method,headers:h,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
 try{const out=await worker.fetch(r,env,{waitUntil:p=>pending.push(p),passThroughOnException(){}});await Promise.all(pending.splice(0));
  res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()))}
 catch(e){console.error(e);res.writeHead(500);res.end(String(e.stack))}
});
await new Promise(r=>server.listen(Number(process.env.PORT||8787),'127.0.0.1',r));
// Endpoint de inspeção só do teste (fora do Worker): mostra o R2 simulado.
const insp=http.createServer((req,res)=>{const k=decodeURIComponent(req.url.slice(1));const o=bucket.m.get(k);
 if(req.url==='/__keys'){res.end(JSON.stringify([...bucket.m.keys()]));return}
 if(req.method==='PUT'){const ch=[];req.on('data',c=>ch.push(c));req.on('end',()=>{bucket.put(k,Buffer.concat(ch).toString()).then(()=>res.end('ok'))});return}
 res.end(o?new TextDecoder().decode(o.bytes):'null')});
insp.listen(Number(process.env.PORT||8787)+1,'127.0.0.1');
fs.writeFileSync(''+(process.env.TOKENS||'/tmp/salao-tokens.json')+'',JSON.stringify({carlos:token('carlos@escritorio.test'),marisa:token('marisa@salao.test'),outra:token('intrusa@exemplo.test'),MARISA,OUTRA}));
console.log('pronto');
