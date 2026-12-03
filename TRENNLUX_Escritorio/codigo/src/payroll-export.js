// Amounts remain in CHF. Ledger account mappings belong to the future accounting integration.
async function payrollCostsExport(req,bucket,prefix,path){
 const company=path.slice('/escritorio/payroll-export/'.length);
 if(!payrollIdentifier(company)||req.method!=='GET')return json({},404);
 const url=new URL(req.url);
 const from=url.searchParams.get('from'),to=url.searchParams.get('to');
 const route='/escritorio/payroll/'+company+'/costs';
 url.pathname=route;
 const response=await payrollRoute(new Request(url),bucket,prefix,route);
 if(!response.ok)return response;
 const data=await response.json();
 function cell(value){
  let text=String(value);
  if(/^[\s]*[=+@-]/.test(text)&&!/^-[0-9]+\.[0-9]{2}$/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
 }
 const rows=[['Periode von','Periode bis','Beitrag','Arbeitnehmer CHF','Arbeitgeber CHF','Berechnet CHF','Bezahlt CHF','Offen CHF']];
 for(const row of data.rows){
  rows.push([from,to,row.label,...['employeeCents','employerCents','totalCents','paidCents','pendingCents'].map(key=>(row[key]/100).toFixed(2))]);
 }
 const csv='\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n';
 return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="Personalaufwand-'+from+'-'+to+'.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
