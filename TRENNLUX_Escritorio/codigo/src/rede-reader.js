// Read the known REDE workbook layout without executing formulas or macros.
async function redeRows(file){
 if(!file||file.size>16000000)throw Error('Seleciona o ficheiro Excel REDE (até 16 MB).');
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
 if(end<0||v.getUint32(end,true)!==0x06054b50)throw Error('O ficheiro não é um livro XLSX.');
 const decoder=new TextDecoder(),files=new Map();
 let pos=v.getUint32(end+16,true);
 for(let i=0;i<v.getUint16(end+10,true);i++){
  if(v.getUint32(pos,true)!==0x02014b50)throw Error('Índice XLSX inválido.');
  const len=v.getUint16(pos+28,true),name=decoder.decode(bytes.slice(pos+46,pos+46+len));
  files.set(name,{offset:v.getUint32(pos+42,true),size:v.getUint32(pos+20,true),raw:v.getUint32(pos+24,true),method:v.getUint16(pos+10,true)});
  pos+=46+len+v.getUint16(pos+30,true)+v.getUint16(pos+32,true);
 }
 async function xml(path){
  const f=files.get(path);if(!f||f.raw>32000000)throw Error('Folha de cálculo incompatível.');
  const start=f.offset+30+v.getUint16(f.offset+26,true)+v.getUint16(f.offset+28,true),blob=new Blob([bytes.slice(start,start+f.size)]);
  const content=f.method===0?await blob.text():await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  return new DOMParser().parseFromString(content,'application/xml');
 }
 const strings=files.has('xl/sharedStrings.xml')?[...(await xml('xl/sharedStrings.xml')).getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(n=>n.textContent).join('')):[];
 const rows=[...(await xml('xl/worksheets/sheet1.xml')).getElementsByTagName('row')].map(r=>{
  const values={};for(const c of r.getElementsByTagName('c')){
   const key=c.getAttribute('r').replace(/[0-9]/g,''),t=c.getAttribute('t'),raw=c.getElementsByTagName('v')[0]?.textContent||'';
   values[key]=t==='s'?strings[Number(raw)]||'':t==='inlineStr'?c.textContent:t==='e'?'':raw;
   if(key==='G'&&(!t||t==='n')&&raw&&Number(raw)>0&&Number(raw)<100000)values[key]=new Date(Date.UTC(1899,11,30)+Number(raw)*86400000).toISOString().slice(0,10);
  }
  return {line:Number(r.getAttribute('r')),values}
 });
 const header=rows.shift()?.values;if(header?.B!=='N. Cliente'||header?.D!=='Nome'||header?.I!=='Telemovel')throw Error('Os cabeçalhos não correspondem à lista REDE.');
 return rows.filter(r=>Object.values(r.values).some(v=>v.trim())).map(({line,values:c})=>{
  const contact=v=>v&&/[0-9a-zA-Z]/.test(v)?v.trim():'',postal=(c.F||'').trim().match(/^(\d{4}(?:-\d{3})?)\s+(.+)$/);
  const raw=(c.G||'').trim(),d=raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  let dob=d?[d[3],d[2],d[1]].join('-'):raw;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dob)||isNaN(Date.parse(dob))||new Date(dob).toISOString().slice(0,10)!==dob)dob='';
  return {line,redeNo:(c.B||'').trim(),title:(c.C||'').trim(),name:(c.D||'').trim(),street:(c.E||'').trim(),postcode:postal?postal[1]:(c.F||'').trim(),town:postal?postal[2]:'',dob,phone:contact(c.H),mobile:contact(c.I),observations:raw&&!dob?'Data de nascimento na REDE: '+raw:''}
 });
}
