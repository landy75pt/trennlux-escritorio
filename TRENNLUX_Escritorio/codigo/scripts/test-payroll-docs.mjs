import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const box=vm.createContext({TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,setTimeout,console});
vm.runInContext(fs.readFileSync('src/vendor/pdf-lib.min.js','utf8'),box);
vm.runInContext(fs.readFileSync('src/payroll-docs.js','utf8'),box);
const history=Array.from({length:12},(_,i)=>({month:new Date(Date.UTC(2024,i+8,1)).toISOString().slice(0,7),grossCents:i*12000}));
const journal=box.payrollJournal12('2025-09-21',history);
assert.equal(journal.rows[0].period,'2024-09');assert.equal(journal.rows.at(-1).period,'2025-08');
assert.equal(journal.averageCents,66000);assert.equal(box.payrollJournal12('2025-09-21',history.slice(1)).averageCents,null);
assert.throws(()=>box.payrollJournal12('2025-09-21',[...history,history[0]]));
const employee={id:'test-id',name:'Muster Test'},company={id:'company',name:'Beispiel AG'};
const run={id:'run-1',employee,company,employeeId:employee.id,month:'2025-01',version:1,status:'validated',result:{
  grossCents:130000,netCents:120000,payoutCents:120000,lines:[{code:'monthly',label:'Monatslohn',amountCents:100000},{code:'ktg',label:'Krankentaggeld',amountCents:30000}],
  costs:[{code:'AHV',label:'AHV',employeeCents:4000},{code:'QST',label:'Quellensteuer',employeeCents:6000}]}};
const data={employee,company,period:'2025-01',run,runs:[run,{...run,version:2,status:'draft'}]};
assert.equal(box.payrollDocVersions(data.runs,employee.id,'2025').length,1);
assert.equal(box.payrollDocVersions(data.runs,'other','2025').length,0);
assert.match(box.payrollDocumentHTML('Lohnabrechnung',data),/Auszahlungsbetrag/);
const bytes=await box.payrollCertificateBytes(new Uint8Array(fs.readFileSync('src/vendor/estv-form11.pdf')),data,[run]);
const filled=await box.PDFLib.PDFDocument.load(bytes),form=filled.getForm();
for(const [name,value] of [['1','1000'],['7','300'],['8','1300'],['9','40'],['11','1260'],['12','60']]){
  assert.equal(form.getTextField('DezZahlNull_'+name).getText(),value);
}
assert.equal(form.getTextField('TextLinks_D').getText(),'2025');
assert.equal(form.getCheckBox('OptionKreuzOhneRahmen_A').isChecked(),true);
assert.match(form.getTextField('TextLinks_15_1').getText(),/ENTWURF/);
assert.equal(filled.getPageCount(),1);
const closure={status:'validated',confirmSimple:true,revisionIds:['run-1'],from:'2025-01-01',to:'2025-01-31',issuedOn:'2025-02-01',signer:'Muster',place:'Bern'};
assert.equal(box.payrollActiveCertificate({...data,closures:[{...closure,revisionIds:['obsolete']}]},[run]),null);
const finalBytes=await box.payrollCertificateBytes(new Uint8Array(fs.readFileSync('src/vendor/estv-form11.pdf')),{...data,closures:[closure]},[run]);
assert.equal((await box.PDFLib.PDFDocument.load(finalBytes)).getForm().getFields().length,0);
if(process.env.PAYROLL_TEST_PDF)fs.writeFileSync(process.env.PAYROLL_TEST_PDF,finalBytes);
console.log('Document tests passed, including editable and closed official ESTV form 11');
