// Correção do nome em produção: servidor.mjs com SEED=1 NOME_ANTIGO=1.
import fs from 'node:fs';
const T=JSON.parse(fs.readFileSync(process.env.TOKENS||'/tmp/salao-tokens.json'));
const ok=(c,m)=>console.log((c?'ok  ':'FALHOU: ')+m);
const api=async()=>(await fetch('http://127.0.0.1:8787/escritorio/salao/api',{headers:{Cookie:'CF_Authorization='+T.carlos}})).json();
let a=await api();const m=a.companies.find(x=>x.id==='marisa-antiga-1');
ok(m&&/^Marisa Kosmetikerin$/i.test(m.name)&&m.linked&&m.host==='marisa.taskio.ch','a empresa já existente passa a «Marisa Kosmetikerin», continua ligada');
ok(!a.companies.some(x=>/Kosmetik by Marisa/i.test(x.name))&&a.companies.filter(x=>/Marisa/i.test(x.name)).length===1,'sem duplicados nem nome antigo');
const cfg=await (await fetch('http://127.0.0.1:8788/trennlux/salao/config.json')).json();ok(cfg.seeded.includes('marisa-nome-2026-12-07'),'correção feita uma só vez');
const office=await (await fetch('http://127.0.0.1:8788/trennlux/office/state.json')).json();ok(Object.values(office.clients).find(c=>c.id==='marisa-antiga-1')?.street==='Kalkbreitestrasse 42','morada mantém-se');
