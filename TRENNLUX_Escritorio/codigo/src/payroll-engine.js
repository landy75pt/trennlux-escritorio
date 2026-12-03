// Year-specific standard employee contributions. Source: Informationsstelle AHV/IV,
// Merkblätter 2.01 and 2.08, 2025/2026; BSV Sozialversicherungsstatistik 2021–2024. Annual cap pro-rated over 360 insurance days
// and reconciled cumulatively as in Swissdec ELM 5, section 7.12.3.
const payrollStatutory = Object.freeze({
  2021: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, solidarity:0.5, annualCap:14820000},
  2022: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, solidarity:0.5, annualCap:14820000},
  2023: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, annualCap:14820000},
  2024: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, annualCap:14820000},
  2025: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, annualCap:14820000},
  2026: {ahv:4.35, iv:0.7, eo:0.25, alv:1.1, annualCap:14820000}
});

function payrollCalculate({period,employee={},config={},input={},history=[],tax=null}) {
  const lines=[], costs=[], issues=[];
  const issue = message => { if (!issues.includes(message)) issues.push(message); };
  const year=Number(String(period).slice(0,4)), month=Number(String(period).slice(5));
  const periodOK=/^\d{4}-(0[1-9]|1[0-2])$/.test(period);
  if (!periodOK) issue('O mês de processamento é inválido.');
  const legal=payrollStatutory[year];
  if (!legal) issue('Faltam regras legais verificadas para este ano.');
  if (config.year!==year) issue('Falta a configuração da empresa para o ano de processamento.');
  const step=config.roundingCents;
  if (![1,5].includes(step)) issue('Define o arredondamento em 1 ou 5 cêntimos.');
  const quantum=step===5?5:1;
  const rounded = amount => Math.sign(amount)*Math.floor(Math.abs(amount)/quantum+0.5+Number.EPSILON*Math.abs(amount)/quantum)*quantum;
  function percentOf(amount,percent) {
    // Percentage precision up to six decimal places. Half ties go away from zero.
    const scaledRate=BigInt(Math.round(percent*1000000));
    const divisor=100000000n*BigInt(quantum);
    const product=BigInt(Math.abs(amount))*scaledRate;
    return Math.sign(amount)*Number((2n*product+divisor)/(2n*divisor))*quantum;
  }
  function money(value,label,optional=false) {
    if (value==null && optional) return 0;
    if (!Number.isSafeInteger(value)||value<0||value>1e10) {
      issue('Confirma o valor em CHF de '+label+'.'); return 0;
    }
    return value;
  }
  function units(value,label,optional=false) {
    if (value==null&&optional) return 0;
    if (!Number.isFinite(value)||value<0||value>744) {issue('Confirma as horas de '+label+'.');return 0;}
    return value;
  }
  function pct(value,label) {
    if (!Number.isFinite(value)||value<0||value>100) {issue('Confirma a taxa de '+label+' para este ano.');return 0;}
    return value;
  }
  function line(code,label,amountCents) { if(amountCents) lines.push({code,label,amountCents}); return amountCents; }
  function cost(code,label,baseCents,employeeCents,employerCents) {
    costs.push({code,label,baseCents,employeeCents,employerCents,totalCents:employeeCents+employerCents});
  }
  const actualDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&
     !Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const first=period+'-01', last=periodOK?new Date(Date.UTC(year,month,0)).toISOString().slice(0,10):'';
  if (!actualDate(employee.startDate)||employee.endDate&&!actualDate(employee.endDate)) issue('Confirma as datas do contrato.');
  const start=actualDate(employee.startDate)&&employee.startDate>first?employee.startDate:first;
  const end=employee.endDate&&employee.endDate<last?employee.endDate:last;
  if (start>end) issue('O contrato não abrange este mês.');
  const startDay=Number(start.slice(-2)), endDay=end===last?30:Math.min(30,Number(end.slice(-2)));
  // Partial-month payroll conventions vary by contract, independent of insurance days.
  const svDays=start>end?0:Math.max(0,endDay-Math.min(startDay,30)+1);
  if (startDay===31) issue('Entrada no dia 31 exige verificação dos SV-Tage.');
  const fullMonth=start===first&&end===last;
  if (!actualDate(employee.birthDate)) issue('Indica a data de nascimento para verificar a sujeição à AHV/ALV.');
  else {
    const birthYear=Number(employee.birthDate.slice(0,4));
    const periodMonths=year*12+month, birthMonth=birthYear*12+Number(employee.birthDate.slice(5,7));
    const retirementMonths=(employee.sex==='F'&&birthYear<=1963?64*12+Math.max(0,birthYear-1960)*3:65*12);
    if(!['F','M'].includes(employee.sex)) issue('Confirma o sexo para as regras de referência e de seguro.');
    if (year<birthYear+18 || periodMonths>birthMonth+retirementMonths)
      issue('A idade exige um regime contributivo especial. O cálculo normal não pode ser validado.');
  }
  let primary=0;
  if (employee.salaryType==='hourly') {
    primary=line('hourly','Stundenlohn',rounded(units(input.hours,'Stundenlohn')*money(employee.hourlyRateCents,'Stundenlohn')));
  } else if (employee.salaryType==='monthly') {
    const monthly=money(employee.monthlySalaryCents,'Monatslohn');
    primary=line('monthly','Monatslohn',fullMonth?monthly:money(input.partialMonthlyCents,'anteiliger Monatslohn'));
  } else issue('Seleciona Stundenlohn ou Monatslohn.');
  const overtime=units(input.extraHours,'Überstunden',true);
  line('overtime','Überstunden',overtime?rounded(overtime*money(input.extraRateCents,'Überstundenansatz')):0);
  function supplement(code,label,percent,base) {
    const manual=input[code+'Cents'];
    if (manual!=null) return line(code,label,money(manual,label));
    if (employee.salaryType==='hourly'&&percent!=null) return line(code,label,percentOf(base,pct(percent,label)));
    return 0;
  }
  const vacation=supplement('vacation','Ferienentschädigung',config.vacationPercent,primary);
  supplement('holiday','Feiertagsentschädigung',config.holidayPercent,config.holidayIncludesVacation?primary+vacation:primary);
  line('absence','Lohnkürzung Abwesenheit',-money(input.absenceCents,'Lohnkürzung',true));
  line('sickPay','Lohnfortzahlung Krankheit',money(input.sickPayCents,'Lohnfortzahlung Krankheit',true));
  line('accidentPay','Lohnfortzahlung Unfall',money(input.accidentPayCents,'Lohnfortzahlung Unfall',true));
  const before13=lines.reduce((sum,item)=>sum+item.amountCents,0);
  const sameYear=(Array.isArray(history)?history:[]).filter(h=>h&&String(h.period).startsWith(year+'-')&&h.period<period);
  const previous=new Map(sameYear.map(h=>[h.period,h]));
  if(previous.size!==sameYear.length) issue('Há duas versões ativas para o mesmo mês no histórico.');
  const entryPeriod=actualDate(employee.startDate)?employee.startDate.slice(0,7):period;
  let pastDays=0,pastWages=0,pastInsured=0,pastAccrual=0;
  for(let m=1;m<month&&m<=12;m++) {
    const p=year+'-'+String(m).padStart(2,'0');
    if (p<entryPeriod) continue;
    const h=previous.get(p);
    if(!h||h.validatable!==true||!['svDays','svBasisCents','insuredCents','accrued13Cents','released13Cents'].every(k=>Number.isSafeInteger(h[k]))) {
      issue('Falta o processamento validado de '+p+' para os acumulados anuais.'); continue;
    }
    pastDays+=h.svDays;pastWages+=h.svBasisCents;pastInsured+=h.insuredCents;
    pastAccrual+=h.accrued13Cents-h.released13Cents;
  }
  let accrued13Cents=0,released13Cents=0;
  if (config.salaryCount===13) {
    // Ordinary contract base requires explicit definition, particularly supplements/overtime.
    const base=input.thirteenthBaseCents!=null?money(input.thirteenthBaseCents,'Basis 13. Monatslohn'):
      config.thirteenthBasis==='allWages'?before13:config.thirteenthBasis==='basic'?primary:null;
    if(base==null) issue('Define a base contratual do 13. Monatslohn.');
    accrued13Cents=rounded(Math.max(0,base||0)/12);
    if (config.thirteenthMode==='monthly') released13Cents=accrued13Cents;
    else if (config.thirteenthMode==='accrue') {
      if(input.release13||month===config.thirteenthPaymentMonth||employee.endDate?.slice(0,7)===period) released13Cents=pastAccrual+accrued13Cents;
      if(month===12&&pastAccrual+accrued13Cents>released13Cents) issue('Confirma o pagamento ou a regularização do saldo do 13.º salário no fecho do ano.');
    } else issue('Define a modalidade do 13. Monatslohn.');
    line('thirteenth','13. Monatslohn',released13Cents);
  } else if (config.salaryCount!==12) issue('Indica o número contratual de salários.');
  const svBasisCents=before13+released13Cents;
  if(svBasisCents<0) issue('A base contributiva mensal é negativa. Verifica as ausências.');
  line('ktg','Krankentaggeld',money(input.ktgCents,'Krankentaggeld',true));
  line('uvg','Unfalltaggeld',money(input.uvgCents,'Unfalltaggeld',true));
  line('family','Familienzulagen',money(input.familyCents,'Familienzulagen',true));
  if(employee.salaryType==='monthly'&&(input.ktgCents||input.uvgCents||input.sickPayCents||input.accidentPayCents)&&!input.absenceCents)
    issue('Confirma a Lohnkürzung no Monatslohn antes de acrescentar Taggeld ou Lohnfortzahlung.');
  const grossCents=lines.reduce((sum,item)=>sum+item.amountCents,0);
  const cumulativeCap=legal?Math.round(legal.annualCap*(pastDays+svDays)/360):0;
  const insuredCents=Math.max(0,Math.min(cumulativeCap,pastWages+svBasisCents)-pastInsured);
  let employerSocial=0,workerSocial=0;
  if(legal) {
    // Round the combined 5.3% once, then allocate the remainder to EO so all views reconcile.
    workerSocial=employerSocial=percentOf(svBasisCents,legal.ahv+legal.iv+legal.eo);
    const ahv=percentOf(svBasisCents,legal.ahv), iv=percentOf(svBasisCents,legal.ahv+legal.iv)-ahv;
    for(const [code,value] of [['AHV',ahv],['IV',iv],['EO',workerSocial-ahv-iv]]) cost(code,code,svBasisCents,value,value);
    const alv=percentOf(insuredCents,legal.alv);cost('ALV','ALV',insuredCents,alv,alv);
    if(legal.solidarity) {
      const excess=svBasisCents-insuredCents;
      const contribution=percentOf(excess,legal.solidarity);
      cost('ALV2','ALV-Solidaritätsbeitrag',excess,contribution,contribution);
    }
  }
  function policyRate(code,base,options={}) {
    const all=options.rate||config.rates?.[code]||{};
    const rate={...all,...all[employee.sex]};
    const workers=pct(rate.employee,code+' AN'), employers=pct(rate.employer,code+' AG');
    if(code==='Verwaltungskosten'&&employers>5) issue('Os Verwaltungskosten ultrapassam o limite de 5% das contribuições AHV/IV/EO.');
    if(options.employerOnly&&workers!==0) issue(code+' fica a cargo da empresa.');
    cost(code,options.label||code,base,percentOf(base,workers),percentOf(base,employers));
  }
  policyRate('FAK',svBasisCents,{employerOnly:config.fakCanton!=='VS'});
  policyRate('Verwaltungskosten',workerSocial+employerSocial,{employerOnly:true});
  policyRate('BU',insuredCents,{employerOnly:true,label:'UVG BU'});
  if(!Number.isFinite(employee.weeklyHours)||employee.weeklyHours<0||employee.weeklyHours>100) issue('Confirma as horas semanais para o NBU.');
  policyRate('NBU',employee.weeklyHours>=8?insuredCents:0,{label:'UVG NBU'});
  let ktgBase=svBasisCents;
  if(config.ktgBasis==='documented') ktgBase=money(input.ktgBaseCents,'KTG-Basis gemäss Police');
  else if(config.ktgBasis!=='ahv' && (config.rates?.KTG?.employee||config.rates?.KTG?.employer||config.rates?.KTG?.[employee.sex]))
    issue('Confirma a base de KTG prevista na apólice.');
  policyRate('KTG',ktgBase);
  cost('BVG','BVG',null,money(employee.bvgEmployeeCents,'BVG AN'),money(employee.bvgEmployerCents,'BVG AG'));
  for(const rate of Array.isArray(config.rates?.others)?config.rates.others:[]) {
    const bases={ahv:svBasisCents,uvg:insuredCents,contributions:workerSocial+employerSocial};
    if(!rate||typeof rate.name!=='string'||!rate.name.trim()||!Object.hasOwn(bases,rate.base)){
      issue('Verifica a designação e a base da contribuição adicional.');continue;
    }
    policyRate('Zusatz:'+rate.name,bases[rate.base],{rate,label:rate.name});
  }
  let withholding=null;
  if(employee.subjectToQst===true) {
    try {
      if(!tax||typeof payrollWithholding!=='function') throw Error('Falta a tabela oficial ESTV para o cantão e ano.');
      if(tax.year!==year||tax.canton!==employee.taxCanton) throw Error('A tabela ESTV não corresponde ao ano e cantão.');
      if(employee.taxSingleEmployment!==true||!fullMonth||(employee.salaryType==='hourly'&&employee.taxMonthlyPay!==true)||(config.thirteenthMode==='accrue'&&released13Cents>0&&entryPeriod>year+'-01')||employee.taxForeignWorkdays===true)
        throw Error('A Quellensteuer exige determinação específica do rendimento para a taxa neste caso.');
      let annual;
      if (tax.model==='Jahresmodell') {
        // KS45 §7.2–7.3: ordinary full-year monthly contract, taking known wage changes into account.
        // Variable hourly wages, under-year annualisation and non-periodic payments require different projections.
        if(employee.salaryType!=='monthly'||entryPeriod>year+'-01'||employee.endDate&&employee.endDate<year+'-12-31'
          ||config.salaryCount!==12||lines.some(l=>!['monthly','family'].includes(l.code)))
          throw Error('Jahresmodell: a composição ou periodicidade deste salário exige uma projeção anual específica.');
        const priorTaxableByCode=Object.create(null);
        let priorTaxable=0,priorWithheldCents=0;
        for(let m=1;m<month;m++) {
          const row=previous.get(year+'-'+String(m).padStart(2,'0'))?.withholding;
          if(!row||row.model!=='Jahresmodell'||row.tableHash!==tax.sha256)
            throw Error('Jahresmodell: faltam retenções validadas do mesmo cantão para a reconciliação.');
          priorTaxableByCode[row.code]=(priorTaxableByCode[row.code]||0)+row.taxableCents;
          priorTaxable+=row.taxableCents;priorWithheldCents+=row.amountCents;
        }
        annual={historyComplete:true,priorTaxableByCode,priorWithheldCents,rateIncomeAnnualCents:priorTaxable+grossCents*(13-month)};
      }
      withholding=payrollWithholding(tax,{month:period,code:employee.taxCode,taxableCents:grossCents,rateIncomeCents:grossCents,annual});
      if(!Number.isSafeInteger(withholding.amountCents)||(tax.model!=='Jahresmodell'&&withholding.amountCents<0)) throw Error('A tabela não devolveu uma retenção válida.');
      cost('QST','Quellensteuer',grossCents,withholding.amountCents,0);
    } catch(e) {issue(e.message);}
  } else if(employee.subjectToQst!==false) issue('Confirma a sujeição à Quellensteuer.');
  const netCents=grossCents-costs.reduce((sum,item)=>sum+item.employeeCents,0);
  const expenses=line('expenses','Effektive Spesen',money(input.expensesCents,'effektive Spesen',true));
  const advance=line('advance','Lohnvorschuss',-money(input.advanceCents,'Lohnvorschuss',true));
  const payoutCents=netCents+expenses+advance;
  if(payoutCents<0) issue('O valor a pagar é negativo.');
  if(input.splitPayments!=null) {
    if(!Array.isArray(input.splitPayments)) issue('Confirma os pagamentos repartidos.');
    else if(input.splitPayments.length&&input.splitPayments.reduce((sum,p)=>sum+money(p?.amountCents,'Teilzahlung'),0)!==payoutCents)
      issue('A soma dos pagamentos repartidos difere do Auszahlungsbetrag.');
  }
  return {period,lines,costs,grossCents,netCents,payoutCents,issues,validatable:issues.length===0,
    svDays,svBasisCents,insuredCents,accrued13Cents,released13Cents,withholding,
    payments:(Array.isArray(input.splitPayments)?input.splitPayments:[]).map(p=>({amountCents:p?.amountCents,recipient:String(p?.recipient||'').slice(0,160)}))};
}
