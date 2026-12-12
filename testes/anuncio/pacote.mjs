// Pacote do mês (servidor): formulário 716.007 + para cada candidatura enviada o anúncio com o
// aspeto do portal + cópia do e-mail. Usa uma cópia do Worker que exporta ravMonthPackage.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),portal=here+'/portal',index=JSON.parse(fs.readFileSync(portal+'/index.json'));
globalThis.fetch=async u=>{const s=String(u?.url||u),p=index[s];if(!p)throw Error('Pedido externo bloqueado no teste: '+s);return p.file?new Response(fs.readFileSync(portal+'/'+p.file),{headers:{'Content-Type':p.type}}):new Response('',{status:p.status})};
const copy=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'rav-')),'w.mjs');
fs.writeFileSync(copy,fs.readFileSync(here+'/../../cloudflare/standalone.js','utf8')+'\nexport {ravMonthPackage,adCaptureClient};\n');
const {ravMonthPackage,adCaptureClient}=await import(copy);
const m=new Map(),bucket={async get(k){const v=m.get(k);return v?{etag:'e'+v.n,async json(){return JSON.parse(new TextDecoder().decode(v.b))},async text(){return new TextDecoder().decode(v.b)},async arrayBuffer(){return v.b.buffer.slice(v.b.byteOffset,v.b.byteOffset+v.b.length)}}:null},
 async put(k,v,o={}){const cur=m.get(k);if(o.onlyIf?.etagMatches&&(!cur||'e'+cur.n!==o.onlyIf.etagMatches))return null;if(o.onlyIf?.etagDoesNotMatch==='*'&&cur)return null;m.set(k,{b:typeof v==='string'?new TextEncoder().encode(v):new Uint8Array(v),n:(cur?.n||0)+1});return {}}};
const P='trennlux/',ok=(c,t)=>{console.log((c?'ok  ':'FALHOU: ')+t);if(!c)process.exitCode=1};
const app=(id,o)=>({id,docs:[],date:'2026-12-09',...o});
const c={id:'joaquim-1',name:'Joaquim Jorge Coutinho Ferreira',lastName:'Coutinho Ferreira',firstName:'Joaquim Jorge',active:true,profile:{ahv:'756.1234.5678.97'},docs:[],apps:[
 app('a-jobs',{company:'Work Selection',job:'Dachdecker (m/w/d)',adUrl:'https://www.jobs.ch/de/stellenangebote/detail/5a3c8e21-7d4b-4c55-9a0e-2f1b6c9d8e70/',sentDate:'2026-12-10',channel:'E-mail',mailTo:'jobs@workselection.ch',mailFrom:'Joaquim Coutinho Ferreira <rav@trennlux.ch>'}),
 app('a-jobup',{company:'Einwohnergemeinde Meikirch',job:'Reinigung',adUrl:'https://www.jobup.ch/de/jobs/detail/8c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f/',sentDate:'2026-12-11',channel:'Portal'}),
 app('a-draft',{company:'Rascunho AG',job:'Maurer',adUrl:'https://www.jobs.ch/de/stellenangebote/detail/5a3c8e21-7d4b-4c55-9a0e-2f1b6c9d8e70/'})]};
await bucket.put(P+'clients/joaquim-1',JSON.stringify(c));
await adCaptureClient(bucket,P,'joaquim-1');
const saved=await (await bucket.get(P+'clients/joaquim-1')).json();
ok(saved.apps.every(a=>a.adCapture),'anúncios guardados (também do rascunho, para não se perderem)');
const pack=await ravMonthPackage(bucket,P,saved,'2026-12');
ok(pack.apps.length===2&&!pack.apps.some(a=>a.id==='a-draft'),'pacote só com as 2 candidaturas enviadas (rascunho fora)');
ok(!pack.notes.some(n=>/Inserat/.test(n)),'sem avisos de Inserat em falta: '+pack.notes.join(' | '));
const out=process.env.SHOTS||'/tmp';fs.writeFileSync(out+'/pacote-dezembro.pdf',pack.bytes);console.log('PDF: '+out+'/pacote-dezembro.pdf');
const again=await (await bucket.get(P+'clients/joaquim-1')).json(),ws=again.apps.find(a=>a.id==='a-jobs');
ok(ws.contactPerson==='Frau Sandra Keller'&&ws.contactPhone==='052 214 00 00'&&ws.companyAddress==='Technikumstrasse 38, 8400 Winterthur','contacto tirado do anúncio: '+[ws.contactPerson,ws.contactPhone,ws.companyAddress].join(' | '));
