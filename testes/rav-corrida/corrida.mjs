// Teste da corrida automática por cliente (18.12.2026): node testes/rav-corrida/corrida.mjs
// R2 e Resend simulados; o Job-Room responde sem anúncios. Verifica: um cliente por corrida, cadeado,
// cliente que «morre» 3 vezes passa à frente, resumo só no fim, resumo parcial às 8h45, resumo repetido se o Resend falhar.
const worker=(await import(new URL('../../cloudflare/standalone.js',import.meta.url).href)).default;
class Obj{constructor(k,b,e){this.key=k;this.bytes=b;this.etag=e;this.size=b.length}async text(){return new TextDecoder().decode(this.bytes)}async json(){return JSON.parse(await this.text())}async arrayBuffer(){return this.bytes.buffer}}
class R2{constructor(){this.m=new Map();this.n=0}async get(k){return this.m.get(k)||null}async head(k){return this.m.get(k)||null}
 async put(k,v,o={}){const cur=this.m.get(k),c=o.onlyIf;if(c?.etagMatches&&(!cur||cur.etag!==c.etagMatches))return null;if(c?.etagDoesNotMatch==='*'&&cur)return null;
  const b=typeof v==='string'?new TextEncoder().encode(v):v instanceof Uint8Array?v:new Uint8Array(v instanceof ArrayBuffer?v:await new Response(v).arrayBuffer());const x=new Obj(k,b,'e'+(++this.n));this.m.set(k,x);return x}
 async delete(k){this.m.delete(k)}async list({prefix=''}={}){return {objects:[...this.m.keys()].sort().filter(k=>k.startsWith(prefix)).map(k=>this.m.get(k)),truncated:false,delimitedPrefixes:[]}}}
const mails=[];let resendFail=0,jobRoomCalls=0;
globalThis.fetch=async(u,o)=>{const s=String(u?.url||u);
 if(s==='https://api.resend.com/emails'){if(resendFail>0){resendFail--;return new Response('{"name":"internal"}',{status:500})}mails.push(JSON.parse(o.body));return Response.json({id:'sim-'+mails.length})}
 if(s.startsWith('https://www.job-room.ch/')){jobRoomCalls++;return Response.json([])}
 throw Error('externo bloqueado: '+s)};
const ok=(c,m)=>{console.log((c?'ok  ':'FALHOU: ')+m);if(!c)process.exitCode=1};
const bucket=new R2(),P='trennlux/';
const env={BUCKET:bucket,OWNER_ID:'trennlux',RAV_MAIL_FROM:'info@trennlux.ch',RAV_MAIL_API_KEY:'re_simulado'};
const cli=(id,name)=>({id,name,active:true,weeklyGoal:3,profile:{town:'Zürich',postcode:'8004'},contract:{start:'2026-01-01'},areaHistory:[{date:'2026-01-01',areas:['Limpezas · Reinigung']}],searchSettings:{canton:'ZH'},apps:[],docs:[]});
for(const [id,n] of [['a','Alves Ana'],['b','Bento Rui'],['c','Costa Maria']])await bucket.put(P+'clients/'+id,JSON.stringify(cli(id,n)));
const tick=t=>new Promise((res,rej)=>{const jobs=[];worker.scheduled({cron:'* 7-17 * * MON-FRI',scheduledTime:Date.parse(t)},env,{waitUntil:p=>jobs.push(p)});Promise.all(jobs).then(res,rej)});
const day=async()=>JSON.parse(await (await bucket.get(P+'rav-automation/dia/2026-12-18.json')).text());
// Sexta 18.12.2026, 8h00 de Zurique = 7h00 UTC.
await tick('2026-12-18T07:00:00Z');let st=await day();
ok(st.order.length===3&&Object.values(st.clients).filter(c=>c.done).length===1,'8:00 trata só 1 cliente ('+st.clients.a.entry?.search+')');
ok(mails.length===0,'ainda sem resumo');
// Cadeado: uma corrida ainda a trabalhar → a seguinte não faz nada.
await bucket.put(P+'rav-automation/lock.json',JSON.stringify({token:'x',until:Date.now()+60e3}));
await tick('2026-12-18T07:01:00Z');st=await day();
ok(Object.values(st.clients).filter(c=>c.done).length===1,'com cadeado fechado a corrida seguinte espera');
await bucket.delete(P+'rav-automation/lock.json');
// O cliente b «morre» 3 vezes (a Cloudflare corta a corrida): fica marcado e passa à frente.
st.clients.b.tries=3;await bucket.put(P+'rav-automation/dia/2026-12-18.json',JSON.stringify(st));
await tick('2026-12-18T07:02:00Z');st=await day();
ok(st.clients.b.done&&st.clients.b.failed,'cliente que falhou 3 vezes passa à frente');
// Resend com erro no resumo: fica registado e repete na corrida seguinte.
resendFail=3;
await tick('2026-12-18T07:03:00Z');st=await day();
ok(st.clients.c.done&&st.summary.completo&&!st.summary.completo.ok,'todos tratados; resumo falhou e ficou registado ('+st.summary.completo?.error+')');
await tick('2026-12-18T07:04:00Z');st=await day();
ok(st.summary.completo.ok&&mails.length===1,'resumo enviado na corrida seguinte');
const m={...mails[0]};ok(m.to[0]==='info@trennlux.ch'&&/Bento Rui/.test(m.text)&&/falhou 3 vezes; o programa continua a tentar/.test(m.text),'resumo diz que o Bento Rui falhou');
console.log('\n--- resumo ---\nAssunto: '+m.subject+'\n'+m.text+'\n---');
// Corridas seguintes: repetições sem novos resumos.
for(let i=5;i<30;i++)await tick('2026-12-18T07:'+String(i).padStart(2,'0')+':00Z');
ok(mails.length===1,'sem resumos repetidos nas corridas seguintes');
st=await day();ok(st.clients.b.retries>=1&&!st.clients.b.failed&&st.clients.b.entry,'o Bento Rui (falhou de manhã) voltou a ser tratado no mesmo dia');ok(st.clients.a.retries>=1&&st.clients.c.retries>=1,'quem ainda precisa de candidatura volta a ser tratado de 10 em 10 min (Ana: '+st.clients.a.retries+' vezes)');
// Segunda 21.12: a 1.ª volta só começa às 8h45 (ex.: corridas cortadas) → resumo parcial; completo quando acaba.
mails.length=0;for(const id of ['d','e','f','g'])await bucket.put(P+'clients/'+id,JSON.stringify(cli(id,'Cliente '+id.toUpperCase())));
await tick('2026-12-21T07:45:00Z');const st2=JSON.parse(await (await bucket.get(P+'rav-automation/dia/2026-12-21.json')).text());
ok(st2.summary.parcial?.ok&&/PARCIAL/.test(mails[0]?.subject),'8:45 sem a volta acabada → resumo PARCIAL ('+mails[0]?.subject+')');
for(let i=46;i<60;i++)await tick('2026-12-21T07:'+i+':00Z');
ok(mails.length===2&&!/PARCIAL/.test(mails[1].subject),'resumo completo quando a volta acaba');
console.log('pedidos ao Job-Room: '+jobRoomCalls);
if(process.env.SAIDA){const fs=await import('node:fs');fs.writeFileSync(process.env.SAIDA,JSON.stringify({first:m,mails,estado:st}))}
