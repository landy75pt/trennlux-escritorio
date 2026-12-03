import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { inflateRawSync } from 'node:zlib';

const source = fs.readFileSync(new URL('../src/payroll-tax.js',import.meta.url),'utf8');
const tax = vm.runInNewContext(source + '\n({payrollTaxFile,payrollTaxBracket,payrollImportTaxTable,payrollWithholding,payrollTaxAmount,payrollTaxManifest,payrollFetchTaxTable})',
  {crypto,TextEncoder,TextDecoder,Blob,DecompressionStream,fetch});
const { payrollTaxBracket: bracket, payrollTaxAmount: amount, payrollWithholding: calc } = tax;

// ESTV FAQ KS45 (2022), questions 4 and 5, supplies the rounding examples.
for (const [base, rate, expected] of [[615780,1278,78695],[525000,889,46670],[835050,1553,129685]]) {
  assert.equal(amount(base,{minimumCents:0,rateBasisPoints:rate}),expected);
}
assert.equal(amount(12000,{minimumCents:500,rateBasisPoints:10}),500);
const row = (lower,min,rate) => [String(lower).padStart(9,'0'),String(min).padStart(9,'0'),String(rate).padStart(5,'0')].join('');
const table = {tariffs:{A0N:row(100,0,800)+row(400100,0,900)}};
assert.equal(bracket(table,'A0N',400099).rateBasisPoints,800);
assert.equal(bracket(table,'A0N',400100).rateBasisPoints,900);
assert.throws(()=>bracket(table,'A1N',400100));
assert.throws(()=>tax.payrollTaxFile(2027,'ZH'));
await assert.rejects(tax.payrollImportTaxTable({year:2026,canton:'ZH',text:'substituted'}));

// Optionally verify every published canton from the ESTV national TXT zip files, offline.
for (const arg of process.argv.slice(2)) {
  const [yearStr,...path]=arg.split('=');
  const year = Number(yearStr), archive = fs.readFileSync(path.join('='));
  let tested=0;
  for (const [canton, entry] of Object.entries(tax.payrollTaxManifest[year])) {
    const [,offset,length]=entry;
    const text = inflateRawSync(archive.subarray(offset,offset+length)).toString('ascii');
    const imported = await tax.payrollImportTaxTable({year,canton,text});
    assert.equal(imported.sha256,entry[0]);
    const code = Object.keys(imported.tariffs).find(x=>/^A0[NY]$/.test(x));
    const sample = {month:year+'-06', code,taxableCents:500000,rateIncomeCents:500000};
    if (imported.model==='Jahresmodell') {
      assert.throws(()=>calc(imported,sample));
      sample.annual={historyComplete:true,rateIncomeAnnualCents:6000000,priorTaxableByCode:{},priorWithheldCents:0};
    }
    const lookup = text.split(/\r?\n/).filter(r=>r.slice(6,9)===code && Number(r.slice(24,33)) <= sample.rateIncomeCents).at(-1);
    if (imported.model === 'Jahresmodell' && Number(lookup.slice(45,54)) > 0) {
      assert.equal(bracket(imported,code,sample.rateIncomeCents).minimumCents,Number(lookup.slice(45,54)));
      assert.throws(()=>calc(imported,sample),/Mindeststeuer/);
      tested++;
      continue;
    }
    const qst = calc(imported,sample);
    assert.equal(qst.rateBasisPoints,Number(lookup.slice(54,59)));
    assert.equal(qst.amountCents, Math.max(Number(lookup.slice(45,54)),Number(lookup.slice(54,59))*50));
    assert.throws(()=>calc(imported,{...sample,month:'2100-01'}));
    if (canton==='ZH') {
      await assert.rejects(tax.payrollImportTaxTable({year,canton,text:text.replace('00ZH','00AG')}));
      if (year === 2026) {
        assert.equal(calc(imported,{...sample, taxableCents:80099,rateIncomeCents:80099}).rateBasisPoints,25);
        assert.equal(calc(imported,{...sample, taxableCents:80100,rateIncomeCents:80100}).rateBasisPoints,24);
      }
    }
    tested++;
  }
  console.log(year + ': ' + tested + ' cantonal ESTV tables verified');
}
console.log('Quellensteuer checks passed');
