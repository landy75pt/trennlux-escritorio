// Ensaio com os dados reais, sem mexer em nada: node testes/documentos/ensaio-exportacao.mjs TRENNLUX-escritorio.json
// Usa as mesmas regras do programa (código copiado de cloudflare/standalone.js) só com o nome do ficheiro e as pastas.
// Os documentos com original serão depois lidos por dentro no servidor (texto ou digitalização).
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../../cloudflare/standalone.js',import.meta.url),'utf8');
const a=src.indexOf('// ── Identificação automática'),b=src.indexOf('// Analisa os documentos por identificar e associa-os.');
const lib=new Function(src.slice(a,b)+';return {identProfiles,identDecide,identNumbers}')();
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),s=data.office,rv=(data.rav||[]).map(c=>({id:c.id,profile:c.profile||{}}));
const profiles=lib.identProfiles(s,rv),docs=s.documents.filter(d=>!d.client);
const out={associados:[],sugestoes:[],semNada:[]};
for(const d of docs){const r=lib.identDecide(d,'',profiles);const row={nome:d.name,pasta:d.relativePath||'',original:!!(d.file||d.pcloudZip),numeros:lib.identNumbers(d).join(' '),cliente:r?.client?s.clients[r.client]?.name:r?.suggested?s.clients[r.suggested]?.name:'',motivo:r?.reason||''};
 (r?.client?out.associados:r?.suggested?out.sugestoes:out.semNada).push(row)}
console.log(JSON.stringify({total:docs.length,associados:out.associados.length,sugestoes:out.sugestoes.length,semNada:out.semNada.length,comOriginal:docs.filter(d=>d.file||d.pcloudZip).length},null,1));
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out,null,1));
