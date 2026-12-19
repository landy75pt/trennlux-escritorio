// Teste do envio único do pedido do Job-Room (19.12.2026): node testes/pedido-jobroom/tempox.mjs
const worker=(await import(new URL('../../cloudflare/standalone.js',import.meta.url).href)).default;
class Obj{constructor(k,b,e){this.key=k;this.bytes=b;this.etag=e;this.size=b.length;this.uploaded=new Date()}async text(){return new TextDecoder().decode(this.bytes)}async json(){return JSON.parse(await this.text())}async arrayBuffer(){return this.bytes.buffer.slice(this.bytes.byteOffset,this.bytes.byteOffset+this.bytes.length)}}
class R2{constructor(){this.m=new Map();this.n=0}async get(k){return this.m.get(k)||null}async head(k){return this.m.get(k)||null}
 async put(k,v,o={}){const cur=this.m.get(k),c=o.onlyIf;if(c?.etagMatches&&(!cur||cur.etag!==c.etagMatches))return null;if(c?.etagDoesNotMatch==='*'&&cur)return null;
  const b=typeof v==='string'?new TextEncoder().encode(v):v instanceof Uint8Array?v:new Uint8Array(v instanceof ArrayBuffer?v:await new Response(v).arrayBuffer());const x=new Obj(k,b,'e'+(++this.n));this.m.set(k,x);return x}
 async delete(k){this.m.delete(k)}async list({prefix=''}={}){return {objects:[...this.m.keys()].sort().filter(k=>k.startsWith(prefix)).map(k=>this.m.get(k)),truncated:false,delimitedPrefixes:[]}}}
const sent=[];
globalThis.fetch=async(u,o)=>{const s=String(u?.url||u);
 if(s==='https://api.resend.com/emails'){sent.push(JSON.parse(o.body));return Response.json({id:'sim-'+sent.length})}
 if(s.startsWith('https://api.resend.com/emails?'))return Response.json({data:[]});
 return new Response('',{status:404})};
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const bucket=new R2(),P='trennlux/';
const env={BUCKET:bucket,OWNER_ID:'trennlux',RAV_MAIL_FROM:'info@trennlux.ch',RAV_MAIL_API_KEY:'re_simulado'};
const doc=(id,name)=>({id,name,kind:'',file:{id:'f'+id,name}});
for(const d of ['cv1','z1','z2','p1'])await bucket.put(P+'files/f'+d,'PDF '+d);
await bucket.put(P+'clients/sandra0001',JSON.stringify({id:'sandra0001',name:'Almeida Sandra',active:true,profile:{town:'Dübendorf',email:'sandra.almeida@gmx.ch'},apps:[],
 docs:[doc('cv1','Lebenslauf Sandra.pdf'),doc('z1','Arbeitszeugnis Blitz.pdf'),doc('z2','Fähigkeitszeugnis.pdf'),doc('p1','Aufenthaltsbewilligung B.pdf')]}));
await bucket.put(P+'clients/outro00001',JSON.stringify({id:'outro00001',name:'Sandra Costa',active:true,profile:{town:'Zürich',email:'x@y.ch'},apps:[],docs:[]}));
const tick=async()=>{const jobs=[];await worker.scheduled({cron:'*/5 * * * *',scheduledTime:Date.now()},env,{waitUntil:p=>jobs.push(p)});await Promise.allSettled(jobs)};
await tick();
const c=await (await bucket.get(P+'clients/sandra0001')).json(),a=c.apps.find(x=>x.requestKey);
const bew=sent.filter(m=>m.to.includes?.('d.fernandes@tempox.ch')||m.to==='d.fernandes@tempox.ch'||JSON.stringify(m.to).includes('tempox'));
const copy=sent.filter(m=>/^Cópia:/.test(m.subject));
ok(bew.length===1,'candidatura enviada à tempoX ('+bew.length+')');
ok(bew[0]&&/Sandra Almeida/.test(bew[0].from)&&bew[0].reply_to?.includes?.('sandra.almeida@gmx.ch')||JSON.stringify(bew[0]||{}).includes('sandra.almeida@gmx.ch'),'remetente Sandra Almeida, respostas para o gmx dela');
ok(bew[0]&&(bew[0].attachments||[]).map(x=>x.filename).join(',')==='Lebenslauf Sandra.pdf,Arbeitszeugnis Blitz.pdf,Fähigkeitszeugnis.pdf','anexos: CV + 2 certificados, sem a autorização');
ok(a&&a.sentDate&&a.company.startsWith('tempoX'),'guardada na ficha com data de envio');
ok(copy.length===1&&copy[0].to.toString().includes('info@trennlux.ch'),'cópia para o escritório');
ok(!sent.some(m=>JSON.stringify(m.to).includes('sandra.almeida@gmx.ch')),'cliente não recebe cópia');
await tick();
ok(sent.filter(m=>JSON.stringify(m.to).includes('tempox')).length===1,'segunda corrida não repete');
console.log('\n--- texto enviado ---\n'+(bew[0]?.text||''));
