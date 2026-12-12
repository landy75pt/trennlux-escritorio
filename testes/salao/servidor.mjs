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
// Portais simulados (teste do anúncio para o RAV): ANUNCIOS_SIMULADOS=<pasta com index.json>.
const portal=process.env.ANUNCIOS_SIMULADOS,portalIndex=portal?JSON.parse(fs.readFileSync(portal+'/index.json')):{};
globalThis.fetch=async(u,o)=>{const s=String(u?.url||u);if(s==='https://'+team+'.cloudflareaccess.com/cdn-cgi/access/certs')return Response.json({keys:[jwk]});
 if(process.env.PUSH_SIMULADO&&/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|api\.push\.apple\.com)\//.test(s)){fs.appendFileSync(process.env.PUSH_SIMULADO,JSON.stringify({url:s,headers:o.headers,body:Buffer.from(o.body).toString('base64')})+'\n');return new Response('',{status:s.includes('/gone')?410:201})}
 if(process.env.RESEND_SIMULADO&&s==='https://api.resend.com/emails'){const m=JSON.parse(o.body);fs.appendFileSync(process.env.RESEND_SIMULADO,JSON.stringify(m)+'\n');return Response.json({id:'sim-'+Date.now()})}
 // pCloud simulado (PCLOUD_SIMULADO=<pasta>): app com acesso só à sua pasta (folderid 0).
 if(process.env.PCLOUD_SIMULADO&&/^https:\/\/(eapi\.pcloud\.com|pcloud\.simulado)\//.test(s)){
  const dir=process.env.PCLOUD_SIMULADO,u=new URL(s),list=fs.readdirSync(dir).filter(n=>!n.startsWith('.')).sort();
  if(u.hostname==='pcloud.simulado')return new Response(fs.readFileSync(dir+'/'+list[Number(u.pathname.split('/').pop())]));
  if(u.searchParams.get('access_token')!=='tok-simulado-12345')return Response.json({result:2094,error:'Invalid access_token provided.'});
  if(u.pathname==='/userinfo')return Response.json({result:0,email:'carlos@exemplo.test'});
  if(u.pathname==='/listfolder'){if(u.searchParams.get('folderid')!=='0'&&u.searchParams.get('path')!=='/Scanner')return Response.json({result:2005,error:'Directory does not exist.'});
   return Response.json({result:0,metadata:{isfolder:true,name:'Scanner',contents:u.searchParams.get('nofiles')?[]:list.map((n,i)=>{const st=fs.statSync(dir+'/'+n);return {isfolder:false,name:n,fileid:1000+i,size:st.size,modified:st.mtime.toUTCString(),hash:st.mtimeMs}})}})}
  if(u.pathname==='/getfilelink')return Response.json({result:0,hosts:['pcloud.simulado'],path:'/f/'+(Number(u.searchParams.get('fileid'))-1000)});
 }
 const page=portalIndex[s];if(page)return page.file?new Response(fs.readFileSync(portal+'/'+page.file),{headers:{'Content-Type':page.type}}):new Response('',{status:page.status});
throw Error('Pedido externo bloqueado no teste: '+s)};
const b64=x=>Buffer.from(x).toString('base64url');
export function token(email,extra){const h=b64(JSON.stringify({alg:'RS256',kid:'k1'})),c=b64(JSON.stringify({aud:[aud],...(email?{email}:{}),...extra,iss:'https://'+team+'.cloudflareaccess.com',exp:Math.floor(Date.now()/1000)+3600}));
 return h+'.'+c+'.'+crypto.sign('sha256',Buffer.from(h+'.'+c),privateKey).toString('base64url')}

const bucket=new R2(),OWNER='trennlux',P=OWNER+'/';
// IA da Cloudflare simulada (testes do «Novo currículo» → importar currículo antigo): IA_SIMULADA=<ficheiro onde ficam os pedidos>.
const aiCalls=[];
const mockAI={async run(model,inp){const c=inp.messages[0].content;
 // Documentos (OCR_SIMULADO=<ficheiro de texto>): a IA «lê» a digitalização e devolve esse texto.
 if(c[0].text.startsWith('TRANSCREVE')){fs.appendFileSync((process.env.OCR_SIMULADO||'/tmp/ocr.txt')+'.pedidos',c.length-1+' imagens\n');return {response:fs.readFileSync(process.env.OCR_SIMULADO,'utf8')}}aiCalls.push({model,text:c[0].text.slice(-3000),images:c.filter(x=>x.type==='image_url').map(x=>x.image_url.url.slice(0,40)+'… '+x.image_url.url.length)});fs.writeFileSync(process.env.IA_SIMULADA,JSON.stringify(aiCalls,null,1));
 return {response:'<think>a pensar</think>Hier ist das JSON:\n'+JSON.stringify({person:{salutation:'Frau',firstName:'Maria',lastName:'Fernandes Costa',street:'Badenerstrasse 120',postcode:'8004',town:'Zürich',dob:'1986-04-12',phone:'078 999 88 77',email:'',nationality:'Portugiesisch',permit:'C',civil:'verheiratet',license:true,licenseCat:'B',children:2,swissSince:'2013'},
 experience:[{from:'04.2016',to:'',current:true,company:'Clean Service AG',place:'Zürich',role:'Reinigungsmitarbeiterin',tasks:['Unterhaltsreinigung von Büros','Bedienung von Reinigungsmaschinen']},{from:'2013',to:'03.2016',current:false,company:'Hotel Seeblick',place:'Küsnacht',role:'Zimmermädchen',tasks:'Reinigung der Gästezimmer; Wäscheservice'},{from:'2005',to:'2012',company:'Supermercado Pingo',place:'Braga, Portugal',role:'Kassiererin',tasks:[]}],
 education:[{from:'2001',to:'2004',type:'sek',school:'Escola Secundária Carlos Amarante',place:'Braga, Portugal',diploma:'12.º ano'},{from:'2019',to:'2019',type:'kurs',school:'Deutschkurs ECAP',place:'Zürich',diploma:'Zertifikat B1'}],
 languages:[{lang:'Portugiesisch',level:'Muttersprache'},{lang:'Deutsch',level:'Mittlere Kenntnisse (B1)'},{lang:'Französisch',level:'Grundkenntnisse (A2)'}]})}}};
const env={...(process.env.IA_SIMULADA||process.env.OCR_SIMULADO?{AI:mockAI}:{}),...(process.env.PCLOUD_SIMULADO?{PCLOUD_CLIENT_ID:'AppSimulada1'}:{}),BUCKET:bucket,ACCESS_TEAM:team,ACCESS_AUD:aud,ALLOWED_EMAILS:'carlos@escritorio.test',OWNER_ID:OWNER,RAV_EXTRA_LOGIN:'paused',...(process.env.RESEND_SIMULADO?{RAV_MAIL_FROM:'info@trennlux.ch',RAV_MAIL_API_KEY:'re_simulado'}:{}),...(process.env.SEED?{}:{SALON_SEED:'off'}),...(process.env.PONTE_PUBLIC_KEY?{PONTE_PUBLIC_KEY:process.env.PONTE_PUBLIC_KEY}:{}),...(process.env.REVISAO?{SALAO_REVISAO_CODIGO:process.env.REVISAO}:{}),...(process.env.PUSH_SIMULADO?{APNS_KEY:crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'pem',type:'pkcs8'}),APNS_KEY_ID:'ABC123DEFG',APNS_TEAM_ID:'TEAM123456'}:{})};
// Dados iniciais: a empresa da Marisa criada como no escritório (cliente + ficha da empresa), e outra empresa.
const MARISA='kosmetik-marisa-1',OUTRA='trennlux-gmbh-1';
await bucket.put(P+'office/state.json',JSON.stringify({clients:{[OUTRA]:{id:OUTRA,name:'Trennlux GmbH',town:'Zürich'}},documents:[]}));
await bucket.put(P+'payroll/companies/'+OUTRA+'/state.json','{}');
// NOME_ANTIGO=1: como em produção antes da correção do nome (empresa «Kosmetik by Marisa» já criada e ligada).
if(process.env.NOME_ANTIGO){const id='marisa-antiga-1',o=await (await bucket.get(P+'office/state.json')).json();o.clients[id]={id,name:'Kosmetik by Marisa',street:'Kalkbreitestrasse 42',postcode:'8003',town:'Zürich'};
 await bucket.put(P+'office/state.json',JSON.stringify(o));await bucket.put(P+'payroll/companies/'+id+'/state.json','{}');
 await bucket.put(P+'salao/config.json',JSON.stringify({salons:{[id]:{emails:[],host:'marisa.taskio.ch',codes:[],since:new Date().toISOString()}},seeded:['marisa-2026-12-07b']}))}

const pending=[];
const server=http.createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c);
 const url='http://'+(/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host||'')?req.headers.host:'127.0.0.1:'+server.address().port)+req.url;
 const h=new Headers();for(const [k,v] of Object.entries(req.headers))h.set(k,Array.isArray(v)?v.join(', '):v);
 const r=new Request(url,{method:req.method,headers:h,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
 try{const out=await worker.fetch(r,env,{waitUntil:p=>pending.push(p),passThroughOnException(){}});await Promise.all(pending.splice(0));
  {const hh=Object.fromEntries([...out.headers].filter(([k])=>k!=="set-cookie"));const sc=out.headers.getSetCookie();if(sc.length)hh["set-cookie"]=sc;res.writeHead(out.status,hh)}res.end(Buffer.from(await out.arrayBuffer()))}
 catch(e){console.error(e);res.writeHead(500);res.end(String(e.stack))}
});
await new Promise(r=>server.listen(Number(process.env.PORT||8787),'127.0.0.1',r));
// Endpoint de inspeção só do teste (fora do Worker): mostra o R2 simulado.
const insp=http.createServer((req,res)=>{const k=decodeURIComponent(req.url.slice(1));const o=bucket.m.get(k);
 if(req.url==='/__keys'){res.end(JSON.stringify([...bucket.m.keys()]));return}
 // Corre o horário automático como a Cloudflare: /__cron?c=*/5 * * * *
 if(req.url.startsWith('/__cron')){const jobs=[];worker.scheduled({cron:new URL(req.url,'http://x').searchParams.get('c')},env,{waitUntil:p=>jobs.push(p)}).then(()=>Promise.all(jobs)).then(()=>res.end('ok'),e=>{res.writeHead(500);res.end(String(e.stack))});return}
 if(req.method==='PUT'){const ch=[];req.on('data',c=>ch.push(c));req.on('end',()=>{bucket.put(k,Buffer.concat(ch).toString()).then(()=>res.end('ok'))});return}
 res.end(o?new TextDecoder().decode(o.bytes):'null')});
insp.listen(Number(process.env.PORT||8787)+1,'127.0.0.1');
fs.writeFileSync(''+(process.env.TOKENS||'/tmp/salao-tokens.json')+'',JSON.stringify({carlos:token('carlos@escritorio.test'),marisa:token('marisa@salao.test'),outra:token('intrusa@exemplo.test'),ponte:token('',{common_name:'ponte-taskio.access'}),MARISA,OUTRA}));
console.log('pronto');
