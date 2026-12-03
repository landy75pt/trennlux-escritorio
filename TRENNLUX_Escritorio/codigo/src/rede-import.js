function releaseRedeRows(s){
 const pending=[];
 for(const row of s.redeReview){
  if(!row.name||!row.redeNo){pending.push(row);continue}
  const {reasons,matches,...fields}=row;
  let id='rede-linha-'+row.line;
  while(Object.hasOwn(s.clients,id))id+='-2';
  s.clients[id]={...fields,name:officeClientName(fields.name),id};
  s.redeSummary.imported++;
 }
 s.redeReview=pending;
 s.redeSummary.review=pending.length;
 s.redeSummary.version=2;
}
function importRede(s,rows){
 officeAssert(!s.redeSummary,'Esta lista já foi importada.');
 officeAssert(Array.isArray(rows)&&rows.length>0&&rows.length<=10000,'Número de linhas inválido.');
 const lines=new Set();
 s.redeReview=rows.map(row=>{
  officeAssert(Number.isInteger(row.line)&&row.line>1&&!lines.has(row.line),'Linha inválida.');
  lines.add(row.line);
  const fields=Object.fromEntries(['name','redeNo','title','street','postcode','town','dob','phone','mobile','observations'].map(k=>[k,officeText(row[k],1000)]));
  return {...fields,line:row.line,reasons:['Nome ou número em falta'],matches:[]};
 });
 s.redeSummary={total:rows.length,imported:0,review:rows.length};
 releaseRedeRows(s);
}
