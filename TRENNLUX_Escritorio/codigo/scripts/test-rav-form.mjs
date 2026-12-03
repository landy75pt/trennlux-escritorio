import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app = fs.readFileSync('src/app.html', 'utf8');
const listeners = {};
const ctx = vm.createContext({ document: { addEventListener(type, listener) { listeners[type] = listener; } }, setTimeout });
const run = code => vm.runInContext(code, ctx);
run(fs.readFileSync('src/vendor/pdf-lib.min.js', 'utf8'));
run(app.slice(app.indexOf('function ravFormDetails'), app.indexOf('function formDetails')));
run(app.slice(app.indexOf('function displayDate'), app.indexOf('\n}', app.indexOf('function displayDate')) + 2));
run(fs.readFileSync('src/export-pdf.js', 'utf8'));

const application = {
  sentDate: '2026-11-24', channel: 'Correio', job: 'Reinigungsmitarbeiterin',
  company: 'Musterfirma AG', companyAddress: 'Seestrasse 4, 8001 Zürich',
  contactPerson: 'Frau Silvie Müller', contactPhone: '044 555 01 02'
};
ctx.apps = [application];
const first = run('ravPrintRows(apps)')[0];
assert.equal(first[0][0], '24.11.2026');
assert.equal(first[1].join('\n'), 'Musterfirma AG, Seestrasse 4, 8001 Zürich\nFrau Silvie Müller, 044 555 01 02');
assert.equal(first[6][0], 'X'); // Written application
assert.equal(first[10][0], 'X'); // Still open

ctx.apps = [{...application, companyAddress: 'Musterstrasse '.repeat(25), official: {phone: '+41 44 555 01 03', result: 'interview'}}];
const long = run('ravPrintRows(apps)');
assert.ok(long.length > 1);
assert.ok(long.some(row => row[1].some(line => line.includes('+41 44 555 01 03'))));
assert.equal(long[0][10].length, 0);
assert.equal(long[0][11][0], 'X');
assert.ok(long.slice(1).every(row => !row[0].length && !row[6].length && !row[11].length));
assert.ok(long.every(row => row[1].length <= 3));
const text = long.flatMap(row => Array.from(row[1])).join(' ');
assert.equal(text.match(/Musterstrasse/g).length, 25);

ctx.apps = Array.from({length: 15}, (_, i) => ({...application, company: 'Musterfirma ' + (i+1)}));
ctx.template = fs.readFileSync('src/vendor/rav-716-007-de.pdf').toString('base64');
const pdf = await run("(async()=>PDFLib.PDFDocument.load(await ravMonthlyPdf(template,{name:'Testperson Erika'},'2026-11',apps)))()");
assert.deepEqual(Array.from(pdf.getPages(), page => page.getRotation().angle), [90, 90, 90, 90]);
assert.equal(pdf.getForm().getFields().length, 0);

// The monthly action opens one PDF on the initial click, including when pop-ups are blocked.
const output={textContent:'',isConnected:true},button={disabled:false},navigations=[];
let popup;
ctx.$=()=>output;
ctx.client={name:'Testperson Erika'};
ctx.reportMonth='2026-11';
ctx.reportRows=[];
ctx.window={open:()=>popup,location:{assign:url=>navigations.push(url)}};
ctx.URL={createObjectURL:blob=>{assert.equal(blob.type,'application/pdf');return 'blob:report'},revokeObjectURL(){}};
ctx.Blob=Blob;
ctx.setTimeout=(fn,ms)=>ms===600000?undefined:setTimeout(fn,ms);
ctx.button=button;
let release;
ctx.fetch=()=>new Promise(resolve=>{release=resolve});
for(const blocked of [false,true]){
  popup=blocked?null:{location:{replace:url=>navigations.push(url)}};
  const pending=run('prepareRavPrint(button)');
  if(popup)assert.equal(popup.opener,null);
  assert.equal(button.disabled,true);
  release({ok:true,arrayBuffer:()=>ctx.template});
  await pending;
  assert.equal(output.textContent,'');
  assert.equal(button.disabled,false);
}
assert.deepEqual(navigations,['blob:report','blob:report']);
popup={close(){this.closed=true}};
ctx.fetch=async()=>({ok:false});
await run('prepareRavPrint(button)');
assert.equal(popup.closed,true);
assert.match(output.textContent,/formulário RAV/);


// The period and individual exports also open directly and retain any missing-attachment notes.
const exportFields={pdfPart:{value:'both'},pdfDay:{value:'2026-11-24'},pdfPeriod:{value:'month'},pdfOutput:output};
ctx.$=key=>exportFields[key];
ctx.client={name:'Test',apps:[{id:'one',sentDate:'2026-11-24'}]};
ctx.exportApplications=async(owner,rows,part)=>{
 assert.equal(rows.length,1);
 assert.equal(rows[0].id,'one');
 assert.equal(part,'both');
 return {bytes:new Uint8Array([1,2,3]),notes:['Falta o original.']};
};
for(const dataset of [{pdfOne:'one'},{pdfPeriod:''}]){
 const exportButton={dataset,disabled:false};
 popup={location:{replace:url=>navigations.push(url)}};
 const before=navigations.length;
 await listeners.click({target:{closest:()=>exportButton}});
 assert.equal(navigations.length,before+1);
 assert.equal(output.textContent,'Falta o original.');
 assert.equal(exportButton.disabled,false);
}
