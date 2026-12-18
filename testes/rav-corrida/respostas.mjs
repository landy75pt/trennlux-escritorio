// Teste das respostas das empresas (18.12.2026): node testes/rav-corrida/respostas.mjs
// Resend simulado (webhook assinado + API de receção); verifica que a resposta chega ao cliente certo.
import crypto from 'node:crypto';
const worker=(await import(new URL('../../cloudflare/standalone.js',import.meta.url).href)).default;
class Obj{constructor(k,b,e){this.key=k;this.bytes=b;this.etag=e;this.size=b.length}async text(){return new TextDecoder().decode(this.bytes)}async json(){return JSON.parse(await this.text())}async arrayBuffer(){return this.bytes.buffer}}
class R2{constructor(){this.m=new Map();this.n=0}async get(k){return this.m.get(k)||null}async head(k){return this.m.get(k)||null}
 async put(k,v,o={}){const cur=this.m.get(k),c=o.onlyIf;if(c?.etagMatches&&(!cur||cur.etag!==c.etagMatches))return null;if(c?.etagDoesNotMatch==='*'&&cur)return null;
  const b=typeof v==='string'?new TextEncoder().encode(v):v instanceof Uint8Array?v:new Uint8Array(v instanceof ArrayBuffer?v:await new Response(v).arrayBuffer());const x=new Obj(k,b,'e'+(++this.n));this.m.set(k,x);return x}
 async delete(k){this.m.delete(k)}async list({prefix=''}={}){return {objects:[...this.m.keys()].sort().filter(k=>k.startsWith(prefix)).map(k=>this.m.get(k)),truncated:false,delimitedPrefixes:[]}}}
const sent=[],inbox={};
globalThis.fetch=async(u,o)=>{const s=String(u?.url||u);
 if(s==='https://api.resend.com/emails'){sent.push(JSON.parse(o.body));return Response.json({id:'sim-'+sent.length})}
 let m=s.match(/^https:\/\/api\.resend\.com\/emails\/receiving\/([\w-]+)(\/attachments)?$/);
 if(m){const e=inbox[m[1]];return m[2]?Response.json({data:(e.files||[]).map((f,i)=>({id:'a'+i,filename:f,download_url:'https://files.sim/'+f}))}):Response.json(e)}
 if(s.startsWith('https://files.sim/'))return new Response('PDF-conteudo');
 throw Error('externo bloqueado: '+s)};
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const bucket=new R2(),P='trennlux/',secret='whsec_'+Buffer.from('segredo-de-teste-123').toString('base64');
const env={BUCKET:bucket,OWNER_ID:'trennlux',RAV_MAIL_FROM:'info@trennlux.ch',RAV_MAIL_API_KEY:'re_simulado',RESEND_WEBHOOK_SECRET:secret,RAV_REPLY_DOMAIN:'bewerbung.trennlux.ch'};
const cli=(id,name,email,apps)=>({id,name,active:true,profile:{town:'Zürich',email},apps,docs:[]});
await bucket.put(P+'clients/k1abcdef99',JSON.stringify(cli('k1abcdef99','Costa Maria','maria.costa@gmail.com',[{id:'x1',company:'Catering Miete AG',job:'Chauffeur/Lager',contactEmail:'bewerbung@catering-miete.ch',sentDate:'2026-12-18'}])));
await bucket.put(P+'clients/k2zzzzzz11',JSON.stringify(cli('k2zzzzzz11','Alves Rui','rui.alves@bluewin.ch',[{id:'y1',company:'Alfa Personal AG',job:'Personalberater/in',contactEmail:'info@alfa-personal.ch',sentDate:'2026-12-18'}])));
const hook=async(data,{sign=true}={})=>{inbox[data.email_id]=data;const body=JSON.stringify({type:'email.received',created_at:new Date().toISOString(),data:{email_id:data.email_id,from:data.from,to:data.to,subject:data.subject,attachments:(data.files||[]).map(f=>({filename:f}))}});
 const id='msg_'+data.email_id,ts=String(Math.floor(Date.now()/1000));
 const sig='v1,'+crypto.createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(id+'.'+ts+'.'+body).digest('base64');
 const jobs=[];const r=await worker.fetch(new Request('https://x.workers.dev/resend/respostas',{method:'POST',body,headers:{'svix-id':id,'svix-timestamp':ts,'svix-signature':sign?sig:'v1,errado'}}),env,{waitUntil:p=>jobs.push(p)});await Promise.all(jobs);return r};
let r=await hook({email_id:'e0',from:'x@y.ch',to:['info@trennlux.ch'],subject:'falso'},{sign:false});ok(r.status===401&&sent.length===0,'webhook sem assinatura válida é recusado');
// 1) Resposta para o endereço próprio do cliente (subdomínio).
const ws=await import(new URL('../../cloudflare/standalone.js',import.meta.url).href);
await hook({email_id:'e1',from:'Recruiting <noreply@jobs-ats.com>',to:['costa.maria-k1abcd@bewerbung.trennlux.ch'],subject:'Eingangsbestätigung Ihrer Bewerbung',text:'Sehr geehrte Damen und Herren, vielen Dank.',files:['Bestaetigung.pdf']});
ok(sent[0]?.to[0]==='maria.costa@gmail.com'&&sent[0].attachments.length===1&&sent[0].reply_to==='noreply@jobs-ats.com','resposta ao endereço do cliente → Maria Costa, com anexo ('+sent[0]?.subject+')');
// 2) Resposta reencaminhada do info@: e-mail da empresa da candidatura enviada.
await hook({email_id:'e2',from:'Alfa Personal <info@alfa-personal.ch>',to:['info@trennlux.ch'],subject:'AW: Bewerbung als Personalberater/in',text:'Guten Tag Herr Alves, wir laden Sie ein.'});
ok(sent[1]?.to[0]==='rui.alves@bluewin.ch'&&/Alfa Personal AG/.test(sent[1].text),'resposta no info@ da Alfa Personal → Rui Alves');
// 3) Confirmação automática de outro endereço do mesmo domínio.
await hook({email_id:'e3',from:'HR <hr@catering-miete.ch>',to:['info@trennlux.ch'],subject:'Ihre Bewerbung',text:'Automatische Antwort.'});
ok(sent[2]?.to[0]==='maria.costa@gmail.com','domínio da empresa (hr@catering-miete.ch) → Maria Costa');
// 4) Sem pistas: vai para o escritório com SEM CLIENTE.
await hook({email_id:'e4',from:'Info <info@desconhecida.ch>',to:['info@trennlux.ch'],subject:'Frage',text:'Hallo'});
ok(sent[3]?.to[0]==='info@trennlux.ch'&&/^SEM CLIENTE/.test(sent[3].subject),'sem cliente → escritório com «SEM CLIENTE»');
// 5) O mesmo webhook duas vezes não reencaminha duas vezes.
await hook({email_id:'e2',from:'Alfa Personal <info@alfa-personal.ch>',to:['info@trennlux.ch'],subject:'AW: Bewerbung als Personalberater/in',text:'x'});
ok(sent.length===4,'repetição do mesmo e-mail é ignorada');
const k2=JSON.parse(await (await bucket.get(P+'clients/k2zzzzzz11')).text());ok(k2.replies?.length===1,'resposta fica registada na ficha do Rui');
console.log('\n--- e-mail que chega ao cliente ---\nPara: '+sent[1].to[0]+'\nResponder para: '+sent[1].reply_to+'\nAssunto: '+sent[1].subject+'\n'+sent[1].text);
if(process.env.SAIDA){const fs=await import('node:fs');fs.writeFileSync(process.env.SAIDA,JSON.stringify(sent))}
