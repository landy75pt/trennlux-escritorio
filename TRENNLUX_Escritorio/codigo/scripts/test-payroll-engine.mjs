import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const engine=vm.runInNewContext(fs.readFileSync(new URL('../src/payroll-engine.js',import.meta.url),'utf8')+'\npayrollCalculate');
const employee={salaryType:'hourly',hourlyRateCents:3000,birthDate:'1994-06-21',startDate:'2026-01-01',sex:'F',weeklyHours:40,bvgEmployeeCents:10000,bvgEmployerCents:11000,subjectToQst:false};
const rate=(employee,employer)=>({employee,employer});
const config={year:2026,salaryCount:12,roundingCents:1,ktgBasis:'ahv',rates:{BU:rate(0,1),NBU:rate(1,0),KTG:rate(.5,.5),FAK:rate(0,1),Verwaltungskosten:rate(0,2)}};
const base={period:'2026-01',employee,config,input:{hours:100}};
const result=(changes={})=>engine({...base,...changes});
const get=(r,code)=>r.costs.find(c=>c.code===code);
const r=result();
assert.equal(r.issues.join('; '),'');
assert.equal(r.grossCents,300000);
assert.equal(r.svDays,30);
assert.equal(r.netCents,266300);
assert.equal(get(r,'Verwaltungskosten').employerCents,636);
assert.equal(get(r,'BVG').employeeCents,10000);
assert.equal(get(result({employee:{...employee,weeklyHours:7.99}}),'NBU').employeeCents,0);
assert.equal(result({input:{hours:100,ktgCents:120000,uvgCents:5000,familyCents:20000,expensesCents:5000,advanceCents:2000}}).payoutCents,r.netCents+148000);
const jan=result({input:{hours:500}});
assert.equal(jan.insuredCents,1235000);
const feb=result({period:'2026-02',input:{hours:100},history:[jan]});
assert.equal(feb.issues.join('; '),'');assert.equal(feb.insuredCents,565000);
const missing=result({period:'2026-02'});assert.equal(missing.validatable,false);
assert.ok(missing.issues.join(' ').includes('2026-01'));
assert.equal(result({history:[jan,jan],period:'2026-02'}).validatable,false);
assert.equal(result({config:{...config,rates:{}}}).validatable,false);
assert.equal(result({employee:{...employee,bvgEmployeeCents:undefined}}).validatable,false);
assert.equal(result({period:'2020-01',config:{...config,year:2020}}).validatable,false);
assert.equal(result({employee:{...employee,subjectToQst:true}}).validatable,false);
const thirteen={...config,salaryCount:13,thirteenthBasis:'basic',thirteenthMode:'accrue'};
const one=result({config:thirteen});
assert.equal(one.accrued13Cents,25000);assert.equal(one.released13Cents,0);
const two=result({period:'2026-02',config:thirteen,input:{hours:100,release13:true},history:[one]});
assert.equal(two.released13Cents,50000);assert.equal(two.grossCents,350000);
const partial=result({employee:{...employee,startDate:'2026-01-16'}});
assert.equal(partial.svDays,15);
const split=result({input:{hours:100,splitPayments:[{amountCents:200000},{amountCents:66300}]}});
assert.equal(split.validatable,true);
assert.equal(result({input:{hours:100,splitPayments:[{amountCents:1}]}}).validatable,false);
assert.equal(result({config:{...config,rates:{...config.rates,FAK:rate(1,1)}}}).validatable,false);
assert.equal(result({config:{...config,fakCanton:'VS',rates:{...config.rates,FAK:rate(.171,1)}}}).validatable,true);
const sex=result({config:{...config,rates:{...config.rates,KTG:{...config.rates.KTG,F:rate(.75,1)}}}});
assert.equal(get(sex,'KTG').employeeCents,2250);
console.log('Motor salarial: cálculo, bases, histórico, arredondamento, baixas, 13.º, repartição e bloqueios verificados.');

for(const year of [2021,2022,2023,2024,2025]){
  const options={period:year+'-01',employee:{...employee,startDate:year+'-01-01'},config:{...config,year},input:{hours:500}};
  const yearJan=result(options);
  assert.equal(yearJan.issues.join('; '),'');
  assert.equal(get(yearJan,'ALV2')?.employeeCents,year<=2022?1325:undefined);
  const yearFeb=result({...options,period:year+'-02',input:{hours:100},history:[yearJan]});
  assert.equal(get(yearFeb,'ALV2')?.employeeCents,year<=2022?-1325:undefined);
}

// Verify the tax engine integration against an actual ESTV archive when supplied.
if(process.argv[2]) {
  const {inflateRawSync}=await import('node:zlib');
  const codes=['payrollCalculate','payrollTaxFile','payrollImportTaxTable','payrollWithholding'];
  const source=['payroll-engine.js','payroll-tax.js'].map(name=>fs.readFileSync(new URL('../src/'+name,import.meta.url),'utf8')).join('\n');
  const api=vm.runInNewContext(source+'\n({'+codes.join(',')+'})',{crypto,TextEncoder,TextDecoder});
  const archive=fs.readFileSync(process.argv[2]);
  for(const canton of ['ZH','GE']) {
    const [,offset,len]=api.payrollTaxFile(2026,canton);
    const raw=inflateRawSync(archive.subarray(offset,offset+len)).toString('ascii');
    const table=await api.payrollImportTaxTable({year:2026,canton,text:raw});
    const code='A0N',person={...employee,subjectToQst:true,taxCanton:canton,taxCode:code,taxSingleEmployment:true,taxMonthlyPay:true};
    if(canton==='GE') Object.assign(person,{salaryType:'monthly',monthlySalaryCents:500000});
    const first=api.payrollCalculate({...base,employee:person,tax:table});
    assert.equal(first.issues.join('; '),'');
    const annual=canton==='GE'?{historyComplete:true,priorTaxableByCode:{},priorWithheldCents:0,rateIncomeAnnualCents:6000000}:undefined;
    const compare=api.payrollWithholding(table,{month:base.period,code,taxableCents:first.grossCents,rateIncomeCents:first.grossCents,annual});
    assert.equal(get(first,'QST').employeeCents,compare.amountCents);
    const second=api.payrollCalculate({...base,period:'2026-02',employee:person,tax:table,history:[first]});
    assert.equal(second.issues.join('; '),'');
    assert.equal(second.withholding.tableHash,first.withholding.tableHash);
  }
  console.log('Integração ESTV verificada para contratos à hora em Zürich e contratos mensais em Genève.');
}
