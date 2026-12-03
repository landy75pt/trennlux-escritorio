async function readOfficeZip(blob){
 const bytes=new Uint8Array(await blob.arrayBuffer()),v=new DataView(bytes.buffer),files=new Map();
 let end=bytes.length-22;
 for(;end>=Math.max(0,bytes.length-65557);end--)if(v.getUint32(end,true)===0x06054b50)break;
 if(end<0||v.getUint32(end,true)!==0x06054b50)throw Error('Índice do arquivo inválido.');
 let pos=v.getUint32(end+16,true);
 for(let i=0;i<v.getUint16(end+10,true);i++){
  if(v.getUint32(pos,true)!==0x02014b50)throw Error('Índice do arquivo inválido.');
  const len=v.getUint16(pos+28,true),name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+len));
  const offset=v.getUint32(pos+42,true),size=v.getUint32(pos+20,true),raw=v.getUint32(pos+24,true),method=v.getUint16(pos+10,true);
  files.set(name,async()=>{
   if(raw>100*1024*1024||![0,8].includes(method))throw Error('Formato ou tamanho incompatível.');
   const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true),data=new Blob([bytes.subarray(start,start+size)]);
   return method===0?data:new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  });
  pos+=46+len+v.getUint16(pos+30,true)+v.getUint16(pos+32,true);
 }
 return files;
}
