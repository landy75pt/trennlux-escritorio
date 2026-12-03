// Match the private 2025 register against original postings. No nominal match
// without the same date, amount and direction is eligible for automatic use.
function exRegisterParty(v){
 return exNorm(String(v||'').replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g,' ').replace(/\b\d{1,2}:\d{2}\b/g,' ').replace(/Fortsetzung siehe nächstes Blatt.*/i,''))
 .replace(/\b(?:chf|be05)\b/g,' ').replace(/\s+/g,' ').trim();
}
function exRegisterKey(r){return [r.date,r.direction,r.cents,exRegisterParty(r.description)].join('|')}
async function exImportRegister(bucket,b){
 exCheck(Array.isArray(b.rows)&&b.rows.length<=500,'Registo inválido.');
 const wageNames=(b.confirmWages||[]).map(exNorm);
 exCheck(wageNames.length<=20&&wageNames.every(n=>n.split(' ').length>=2),'Nome de funcionário inválido.');
 const byKey=new Map(),allowed=new Set(['fuel','fees','cash','income','expense','parking','owner','salary']);
 for(const r of b.rows){
  exCheck(allowed.has(r.role)&&exValidDate(r.date)&&r.date.startsWith('2025')&&exAmount(r.cents)&&r.cents>0&&['out','in'].includes(r.direction)&&typeof r.description==='string'&&/^TR25-\d{4}$/.test(r.id),'Linha inválida.');
  if(r.role==='salary')exCheck(wageNames.length&&r.direction==='out'&&r.cents>=400000&&r.cents<500000,'Ordenado inválido.');
  if(r.role==='owner')exCheck(r.direction==='in'&&b.confirmOwner===true,'Confirmação da entrada do sócio em falta.');
  const k=exRegisterKey(r);byKey.set(k,byKey.has(k)?null:r);
 }
 const report=[];let cursor;
 do{
  const roots=await bucket.list({delimiter:'/',cursor});
  for(const prefix of roots.delimitedPrefixes||[]){
   if(!await bucket.head(prefix+'office/state.json'))continue;
   let next;do{
    const folders=await bucket.list({prefix:prefix+'express/',delimiter:'/',cursor:next});
    for(const folder of folders.delimitedPrefixes||[]){
     const key=folder+'ledger.json',obj=await bucket.get(key);if(!obj)continue;
     const s=await obj.json(),company=folder.slice((prefix+'express/').length,-1);
     const projects=Object.values(s.projects).filter(p=>p.cardLayoutV2&&!p.closed&&!p.archived&&p.currency==='CHF');
     if(!projects.length)continue;
     await exLoadPeople(bucket,prefix,company,await payrollKnownCompany(bucket,prefix,company),s);
     if(!s.trennlux)continue;
     for(const p of projects){
      exCheck(!['running','queued'].includes(p.job?.state),'Projeto em processamento.',409);
      if(wageNames.length){
       const salary=s.roles.salary,bank=exBank(s,p),dups=exGroups(p);
       exCheck(s.accounts[salary]&&salary!==bank,'Conta de salários inválida.');
       const result={};
       for(const r of p.rows){
        if(r.excluded||r.direction!=='out'||!r.date?.startsWith('2025-')||r.cents<400000||r.cents>=500000)continue;
        const party=exRegisterParty(r.description);
        const hits=wageNames.filter(n=>exContains(party,n));if(hits.length!==1||exParty(s,r).carlos)continue;
        const v=result[hits[0]]??={newCount:0,already:0,cents:0,review:0,checks:0,details:[]};
        const uncertain=dups.has(r.id)&&!r.keep||!!r.review;
        const proof=byKey.get(exRegisterKey(r));
        if(!exValidDate(r.date)||uncertain&&!proof){v.review++;v.details.push([r.date,r.cents,r.review||'Possível duplicado']);continue}
        if(r.manual&&!(proof&&r.reason==='Editado'&&r.soll===salary&&(!r.haben||r.haben===bank)&&!dups.has(r.id)&&!r.review)){if(r.soll===salary&&r.haben===bank&&!r.classificationReview){v.already++;v.cents+=r.cents}else {v.review++;v.details.push([r.date,r.cents,r.reason||'Edição manual',r.soll])}continue}
        Object.assign(r,{soll:salary,haben:bank,manual:true,classificationReview:'',reason:'Confirmado manualmente',partyScope:'employee',wageConfirmation:'Confirmação do titular · ordenado entre CHF 4 000 e CHF 4 999.99'});
        if(proof&&r.review==='Conferir as colunas de valor e saldo.')r.review='';
        if(r.review||dups.has(r.id)&&!r.keep)v.checks++;
        v.newCount++;v.cents+=r.cents;
       }
       const final=exSummary(s,p);report.push({result,salary,pending:final.pending});continue;
      }
      const before=exSummary(s,p),freq=new Map(),reasons={},matched={};let ownerCents=0,posted=0;
      for(const r of p.rows){const k=exRegisterKey(r);freq.set(k,(freq.get(k)||0)+1)}
      for(const r of p.rows){
       if(r.manual||r.excluded)continue;
       const k=exRegisterKey(r),hit=byKey.get(k);
       if(hit&&freq.get(k)===1&&(!r.review||r.review==='Conferir as colunas de valor e saldo.')&&!(hit.role==='expense'&&r.cents>=70000)){
        if(hit.role==='owner'){
         if(!s.accounts[s.roles.owner]||before.duplicates.has(r.id)&&!r.keep)continue;
         Object.assign(r,{soll:exBank(s,p),haben:s.roles.owner,manual:true,classificationReview:'',review:'',partyScope:'carlos',reason:'Entrada privada confirmada pelo titular · '+hit.id,ownerConfirmation:hit.id});
         continue;
        }
        r.registerMatch={key:k,role:hit.role,source:hit.id};
        if(r.review==='Conferir as colunas de valor e saldo.')r.review='';
        matched[hit.role]=(matched[hit.role]||0)+1;
       }
      }
      exRefreshRows(s,p);const after=exSummary(s,p);
      for(const r of p.rows){const reason=exPending(s,r,after.duplicates,p);if(reason)reasons[reason]=(reasons[reason]||0)+1}
      for(const r of p.rows)if(r.ownerConfirmation&&r.haben===s.roles.owner&&r.direction==='in'&&!r.excluded&&!exPending(s,r,after.duplicates,p)){ownerCents+=r.cents;posted++}
      report.push({ownerCents,posted,ownerAccount:s.roles.owner,confirmed:after.confirmed,before:before.automatic,automatic:after.automatic,pending:after.pending,total:p.rows.length,reasons,matched});
     }
     delete s.people;const saved=await bucket.put(key,JSON.stringify(s),{onlyIf:{etagMatches:obj.etag}});exCheck(saved,'O projeto mudou. Repete a conferência.',409);
    }next=folders.truncated?folders.cursor:null;
   }while(next);
  }cursor=roots.truncated?roots.cursor:null;
 }while(cursor);
 return {report};
}
