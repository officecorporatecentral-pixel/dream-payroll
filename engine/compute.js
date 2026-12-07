/**
 * Payroll math ported from the HRMS engine (structure core, proration, config checks).
 * Pure: no I/O. Statutory rates are the configured placeholders, not legal advice.
 */
import { BASES, isNum, normName, num, round, safeString, yes } from './util.js';

export function ptForWage(wage, slabs) {
  const list = slabs || [];
  for (let i = 0; i < list.length; i++) {
    const from = num(list[i].from);
    const to = (list[i].to === null || list[i].to === undefined || list[i].to === '')
      ? Infinity : num(list[i].to);
    if (wage >= from && wage <= to) return num(list[i].amount);
  }
  return 0;
}

/**
 * Earnings from a gross pool, in dependency order:
 * PCT_OF_CTC and FIXED, then PCT_OF_GROSS, then PCT_OF_BASIC, then BALANCE.
 */
export function buildEarnings(struct, ctc, pool, pfBaseCode) {
  const byCode = {};
  struct.forEach((r) => {
    if (r.basis === 'PCT_OF_CTC') byCode[r.code] = num(r.value) / 100 * ctc;
    else if (r.basis === 'FIXED') byCode[r.code] = num(r.value);
  });
  struct.forEach((r) => {
    if (r.basis === 'PCT_OF_GROSS') byCode[r.code] = num(r.value) / 100 * pool;
  });
  const basic = (pfBaseCode && byCode[pfBaseCode] !== undefined) ? byCode[pfBaseCode] : 0;
  struct.forEach((r) => {
    if (r.basis === 'PCT_OF_BASIC') byCode[r.code] = num(r.value) / 100 * basic;
  });
  let nonBal = 0;
  let balCode = null;
  struct.forEach((r) => {
    if (r.basis === 'BALANCE') balCode = r.code;
    else nonBal += (byCode[r.code] || 0);
  });
  if (balCode) byCode[balCode] = pool - nonBal;
  let gross = 0;
  struct.forEach((r) => { gross += (byCode[r.code] || 0); });
  return { byCode, gross, basic: (byCode[pfBaseCode] || 0) };
}

/** Empty when the structure can be computed. Basic must not depend on itself. */
export function structureOrderErrors(struct, pfBaseCode) {
  const errors = [];
  const base = String(pfBaseCode || '').toUpperCase().trim();
  if (!base) return errors;
  let baseRow = null;
  const pctOfBasic = [];
  (struct || []).forEach((r) => {
    if (r.series === 'C') return;
    if (String(r.code).toUpperCase() === base) baseRow = r;
    if (r.basis === 'PCT_OF_BASIC') pctOfBasic.push(r.code);
  });
  if (!baseRow || !pctOfBasic.length) return errors;
  if (baseRow.basis === 'PCT_OF_BASIC') {
    errors.push('Basic head ' + base + ' is set as PCT_OF_BASIC — a percentage of itself. ' +
      'Set Basic as PCT_OF_GROSS, PCT_OF_CTC or FIXED.');
  } else if (baseRow.basis === 'BALANCE') {
    errors.push('Basic head ' + base + ' is the BALANCE head, but ' + pctOfBasic.join(', ') +
      ' are a percentage of Basic. The balance depends on them and they depend on it — ' +
      'this cannot be computed. Make another head the BALANCE.');
  }
  return errors;
}

/**
 * Full-month figures from CTC.
 * PF is a ceiling: 12% of min(Basic, 15000) when the employee flag is on.
 * ESIC is a gate: if rounded full-month gross >= 21000, ESIC is zero even for one day worked.
 * When CTC includes employer cost, employer PF/ESIC are solved by fixed-point iteration.
 */
export function computeStructureCore(input, cfg) {
  const warnings = [];
  let errors = [];
  const ctc = num(input.ctc);
  const st = cfg.statutory || {};
  const dec = num(st.ROUND_DECIMALS);
  const names = cfg.headNames || {};
  const allRows = cfg.structure || [];
  const struct = allRows.filter((r) => r.series !== 'C');
  const benRows = allRows.filter((r) => r.series === 'C');

  const includesER = yes(st.CTC_INCLUDES_EMPLOYER_CONTRIB, 'No');
  const pfBaseCode = String(st.PF_BASE_CODE || '').toUpperCase();
  const pfApplicable = yes(st.PF_APPLICABLE, 'Yes');
  const esicApplicable = yes(st.ESIC_APPLICABLE, 'Yes');
  const ptApplicable = yes(st.PT_APPLICABLE, 'No');
  const pfOn = pfApplicable && !!input.pfEligible;
  const esicFlag = esicApplicable && !!input.esicEligible;
  const ceiling = num(st.PF_BASIC_CEILING || st.PF_WAGE_CEILING);
  const esLimit = num(st.ESIC_GROSS_LIMIT || st.ESIC_WAGE_THRESHOLD);
  const pfEeRate = num(st.PF_EMPLOYEE_RATE);
  const pfErRate = num(st.PF_EMPLOYER_RATE);
  const esEeRate = num(st.ESIC_EMPLOYEE_RATE);
  const esErRate = num(st.ESIC_EMPLOYER_RATE);

  const balRows = struct.filter((r) => r.basis === 'BALANCE');
  if (balRows.length !== 1) {
    errors.push('Pay structure needs exactly one BALANCE row; found ' + balRows.length + '.');
  }
  errors = errors.concat(structureOrderErrors(struct, pfBaseCode));
  if (ctc <= 0) {
    errors.push('CTC is ' + ctc + '. A zero, blank or non-numeric CTC on the employee master ' +
      'cannot produce a payslip. (A value typed as "30,000" reads as 0.)');
  }

  function pfWageOf(basic) { return ceiling > 0 ? Math.min(basic, ceiling) : basic; }

  const benefits = benRows.map((r) => {
    let amt = 0;
    if (r.basis === 'FIXED') amt = num(r.value);
    else if (r.basis === 'PCT_OF_CTC') amt = num(r.value) / 100 * ctc;
    else errors.push('Benefit ' + r.code + ' has Basis ' + r.basis + '. Benefits may only be FIXED or PCT_OF_CTC.');
    return { code: r.code, name: r.name || names[r.code] || r.code, amount: round(amt, dec), benefit: true };
  });
  let totalBen = 0;
  benefits.forEach((b) => { totalBen += b.amount; });
  const ctcForPay = ctc - totalBen;

  let employerPF = 0;
  let built = null;
  for (let i = 0; i < 15; i++) {
    const pool = includesER ? (ctcForPay - employerPF) : ctcForPay;
    built = buildEarnings(struct, ctc, pool, pfBaseCode);
    const newPF = pfOn ? (pfErRate / 100) * pfWageOf(built.basic) : 0;
    const done = Math.abs(newPF - employerPF) < 0.5;
    employerPF = newPF;
    if (done) break;
  }
  let grossForGate = 0;
  struct.forEach((r) => { grossForGate += round(built.byCode[r.code] || 0, dec); });

  const esicApplies = esicFlag && (esLimit > 0 ? grossForGate < esLimit : true);

  let employerES = 0;
  if (esicApplies) {
    for (let j = 0; j < 15; j++) {
      const pool2 = includesER ? (ctcForPay - employerPF - employerES) : ctcForPay;
      built = buildEarnings(struct, ctc, pool2, pfBaseCode);
      const nPF = pfOn ? (pfErRate / 100) * pfWageOf(built.basic) : 0;
      const nES = (esErRate / 100) * built.gross;
      const ok2 = Math.abs(nPF - employerPF) < 0.5 && Math.abs(nES - employerES) < 0.5;
      employerPF = nPF;
      employerES = nES;
      if (ok2) break;
    }
  }

  let gross = 0;
  struct.forEach((r) => { gross += round(built.byCode[r.code] || 0, dec); });
  const basic = round(built.basic, dec);

  const pfEmp = pfOn ? (pfEeRate / 100) * pfWageOf(basic) : 0;
  const esEmp = esicApplies ? (esEeRate / 100) * gross : 0;
  const ptWage = String(st.PT_BASE || 'GROSS').toUpperCase() === 'BASIC' ? basic : gross;
  const pt = ptApplicable ? ptForWage(ptWage, cfg.ptSlabs || []) : 0;

  if (pfApplicable && !input.pfEligible && ceiling > 0 && basic <= ceiling) {
    warnings.push('PF not deducted, but Basic ' + round(basic, 0) +
      ' is within the PF limit — confirm this is intentional.');
  }
  if (esicApplicable && !input.esicEligible && esLimit > 0 && grossForGate < esLimit) {
    warnings.push('ESIC not deducted, but gross ' + round(grossForGate, 0) +
      ' is below the ESIC limit — confirm this is intentional.');
  }
  if (esicFlag && !esicApplies && esLimit > 0) {
    warnings.push('Gross ' + round(grossForGate, 0) + ' is at or above the ESIC limit ' +
      esLimit + ' — ESIC not applicable.');
  }
  if (ptApplicable && !(cfg.ptSlabs || []).length) {
    warnings.push('PT is switched on but PT slabs are empty — PT computed as 0.');
  }

  function nm(code, fb) { return names[code] || fb; }

  const earnings = struct.map((r) => ({
    code: r.code,
    name: r.name || nm(r.code, r.code),
    amount: round(built.byCode[r.code] || 0, dec),
  }));
  earnings.forEach((e) => {
    if (e.amount < 0) {
      errors.push('Earning head ' + e.code + ' (' + e.name + ') computes NEGATIVE (' + e.amount +
        '). The fixed heads exceed the CTC — check the structure against this salary.');
    }
  });
  const deductions = [
    { code: st.PF_EMPLOYEE_CODE, name: nm(st.PF_EMPLOYEE_CODE, 'PF Employee'), amount: round(pfEmp, dec) },
    { code: st.ESIC_EMPLOYEE_CODE, name: nm(st.ESIC_EMPLOYEE_CODE, 'ESIC Employee'), amount: round(esEmp, dec) },
    { code: st.PT_CODE, name: nm(st.PT_CODE, 'Professional Tax'), amount: round(pt, dec) },
  ];
  const employerContrib = [
    { code: st.PF_EMPLOYER_CODE, name: nm(st.PF_EMPLOYER_CODE, 'PF Employer'), amount: round(employerPF, dec) },
    { code: st.ESIC_EMPLOYER_CODE, name: nm(st.ESIC_EMPLOYER_CODE, 'ESIC Employer'), amount: round(employerES, dec) },
  ].concat(benefits.map((b) => ({ code: b.code, name: b.name, amount: b.amount, benefit: true })));

  if (totalBen >= ctc && ctc > 0) {
    errors.push('Benefits (' + round(totalBen, 0) + ') use up the whole CTC (' + round(ctc, 0) + ').');
  }

  let grossEarnings = 0;
  earnings.forEach((e) => { grossEarnings += e.amount; });
  let totalDed = 0;
  deductions.forEach((d) => { totalDed += d.amount; });
  let totalEr = 0;
  employerContrib.forEach((c) => { totalEr += c.amount; });

  if (grossEarnings - totalDed < 0) {
    errors.push('Net pay is negative (' + round(grossEarnings - totalDed, dec) +
      '). Deductions exceed gross earnings.');
  }
  if (includesER && Math.abs((grossEarnings + totalEr) - ctc) > 2) {
    warnings.push('Computed CTC ' + round(grossEarnings + totalEr, 0) +
      ' differs from input CTC ' + round(ctc, 0) + '. Check the structure rules.');
  }

  return {
    earnings,
    deductions,
    employerContrib,
    totals: {
      grossEarnings: round(grossEarnings, dec),
      totalDeductions: round(totalDed, dec),
      netPay: round(grossEarnings - totalDed, dec),
      employerCost: round(totalEr, dec),
      ctc: round(grossEarnings + totalEr, dec),
    },
    flags: {
      pfOn,
      esicApplies,
      ptApplicable,
      fullGross: round(grossForGate, dec),
      fullBasic: round(basic, dec),
    },
    errors,
    warnings,
  };
}

/**
 * Scale a full month by payable days / denominator.
 * PF ceiling applies to earned Basic and is not itself prorated (unless configured).
 * The ESIC gate stays the full-month decision; the amount uses earned gross.
 */
export function prorateCore(input, cfg, payableDays, totalDays, hold) {
  const st = cfg.statutory || {};
  const dec = num(st.ROUND_DECIMALS);
  const full = computeStructureCore(input, cfg);
  const warnings = full.warnings.slice();
  const errors = full.errors.slice();

  let td = num(totalDays);
  if (td <= 0) {
    errors.push('Total days for the month is ' + totalDays + '. Cannot prorate.');
    td = 30;
  }
  let pd = num(payableDays);
  if (pd < 0) pd = 0;
  if (pd > td) {
    warnings.push('Payable days ' + pd + ' exceeds ' + td + ' — capped.');
    pd = td;
  }
  const factor = pd / td;
  const pfBaseCode = String(st.PF_BASE_CODE || '').toUpperCase();
  const names = cfg.headNames || {};
  function nm(code, fb) { return names[code] || fb; }

  const earnings = full.earnings.map((e) => ({
    code: e.code, name: e.name, amount: round(e.amount * factor, dec),
  }));
  let gross = 0;
  let earnedBasic = 0;
  earnings.forEach((e) => {
    gross += e.amount;
    if (e.code === pfBaseCode) earnedBasic = e.amount;
  });

  const ceiling = num(st.PF_BASIC_CEILING || st.PF_WAGE_CEILING);
  const effCeiling = yes(st.PF_CEILING_PRORATE, 'No') ? ceiling * factor : ceiling;
  const pfWage = effCeiling > 0 ? Math.min(earnedBasic, effCeiling) : earnedBasic;
  const pfEmp = full.flags.pfOn ? (num(st.PF_EMPLOYEE_RATE) / 100) * pfWage : 0;
  const pfEr = full.flags.pfOn ? (num(st.PF_EMPLOYER_RATE) / 100) * pfWage : 0;
  const esEmp = full.flags.esicApplies ? (num(st.ESIC_EMPLOYEE_RATE) / 100) * gross : 0;
  const esEr = full.flags.esicApplies ? (num(st.ESIC_EMPLOYER_RATE) / 100) * gross : 0;

  let pt = 0;
  if (full.flags.ptApplicable && pd > 0) {
    const ptWage = String(st.PT_BASE || 'GROSS').toUpperCase() === 'BASIC'
      ? full.flags.fullBasic : full.flags.fullGross;
    pt = ptForWage(ptWage, cfg.ptSlabs || []);
  }

  const deductions = [
    { code: st.PF_EMPLOYEE_CODE, name: nm(st.PF_EMPLOYEE_CODE, 'PF Employee'), amount: round(pfEmp, dec) },
    { code: st.ESIC_EMPLOYEE_CODE, name: nm(st.ESIC_EMPLOYEE_CODE, 'ESIC Employee'), amount: round(esEmp, dec) },
    { code: st.PT_CODE, name: nm(st.PT_CODE, 'Professional Tax'), amount: round(pt, dec) },
  ];
  const benefits = full.employerContrib.filter((c) => c.benefit).map((b) => ({
    code: b.code, name: b.name, amount: round(b.amount * factor, dec), benefit: true,
  }));
  const employerContrib = [
    { code: st.PF_EMPLOYER_CODE, name: nm(st.PF_EMPLOYER_CODE, 'PF Employer'), amount: round(pfEr, dec) },
    { code: st.ESIC_EMPLOYER_CODE, name: nm(st.ESIC_EMPLOYER_CODE, 'ESIC Employer'), amount: round(esEr, dec) },
  ].concat(benefits);

  let totalDed = 0;
  deductions.forEach((d) => { totalDed += d.amount; });
  let totalEr = 0;
  employerContrib.forEach((c) => { totalEr += c.amount; });
  let h = num(hold);
  if (h < 0) h = 0;
  const net = round(gross - totalDed, dec);
  if (h > net) {
    warnings.push('Hold ' + h + ' exceeds net ' + net + ' — hold capped to net.');
    h = Math.max(0, net);
  }

  return {
    earnings,
    deductions,
    employerContrib,
    totals: {
      payableDays: pd,
      totalDays: td,
      grossEarnings: round(gross, dec),
      totalDeductions: round(totalDed, dec),
      hold: round(h, dec),
      netPay: net,
      netPayable: round(net - h, dec),
      employerCost: round(totalEr, dec),
    },
    flags: full.flags,
    errors,
    warnings,
  };
}

export function validateStructureRows(rows, headByCode, st) {
  const errors = [];
  const warnings = [];
  rows = rows || [];
  if (!rows.length) {
    errors.push('has no rows.');
    return { errors, warnings };
  }
  const seen = {};
  let balCount = 0;
  const earnRows = [];
  const statutoryEr = [
    safeString(st.PF_EMPLOYER_CODE).toUpperCase(),
    safeString(st.ESIC_EMPLOYER_CODE).toUpperCase(),
  ];
  rows.forEach((r) => {
    const code = safeString(r.code).toUpperCase();
    const basis = safeString(r.basis).toUpperCase();
    if (seen[code]) errors.push('lists ' + code + ' twice — it would be counted twice.');
    seen[code] = true;
    const head = headByCode[code];
    if (!head) {
      errors.push('uses ' + code + ', which is not in the Pay Head Master.');
      return;
    }
    if (!head.active) errors.push('uses ' + code + ' ("' + head.name + '"), which is DEACTIVATED.');
    if (!BASES.includes(basis)) errors.push(code + ' has an unknown Basis "' + r.basis + '".');
    if (basis !== 'BALANCE') {
      if (!isNum(r.value)) {
        errors.push(code + ' has a non-numeric Value "' + r.value + '". (A percentage must be 40, not "40%".)');
      } else if (Number(r.value) < 0) {
        errors.push(code + ' has a negative Value.');
      } else if (basis.indexOf('PCT_') === 0 && Number(r.value) > 100) {
        warnings.push(code + ' percentage is ' + r.value + ' — above 100.');
      }
    }
    if (head.series === 'E') {
      earnRows.push({ code, basis, series: 'E' });
      if (basis === 'BALANCE') balCount++;
    } else if (head.series === 'C') {
      if (statutoryEr.includes(code)) {
        errors.push(code + ' is the statutory employer PF/ESIC head — it is computed automatically and cannot be a benefit row.');
      } else if (basis !== 'FIXED' && basis !== 'PCT_OF_CTC') {
        errors.push('benefit ' + code + ' must be FIXED or PCT_OF_CTC (it is part of CTC only).');
      }
    } else {
      errors.push(code + ' is a D-series deduction. Deductions do not belong in a compensation structure.');
    }
  });
  if (balCount !== 1) errors.push('must have exactly one BALANCE earning; found ' + balCount + '.');
  const pfBase = safeString(st.PF_BASE_CODE).toUpperCase().trim();
  if (pfBase) {
    const hasBase = earnRows.some((r) => r.code === pfBase);
    if (!hasBase) {
      errors.push('has no ' + pfBase + ' row (PF_BASE_CODE, the Basic). PF and every PCT_OF_BASIC head would be zero.');
    } else {
      structureOrderErrors(earnRows, pfBase).forEach((m) => errors.push(m));
    }
  }
  return { errors, warnings };
}

/**
 * Pre-flight. `ok: false` blocks generation and finalization.
 * heads: [{code,name,series,active}], structures: { CODE: rows }, statutory map, ptSlabs.
 */
export function validateConfig(bundle) {
  const errors = [];
  const warnings = [];
  const heads = bundle.heads || [];
  if (!heads.length) errors.push('Pay Head Master is empty. Create the pay heads first.');
  const seenCode = {};
  const seenName = {};
  const headByCode = {};
  heads.forEach((h) => {
    if (seenCode[h.code]) {
      errors.push('Duplicate pay-head code ' + h.code + ' ("' + seenCode[h.code] + '" and "' + h.name + '"). A code must mean exactly one thing.');
    } else seenCode[h.code] = h.name;
    const n = normName(h.name);
    if (seenName[n]) {
      errors.push('Duplicate pay-head name "' + h.name + '" (' + seenName[n] + ' and ' + h.code + ').');
    } else seenName[n] = h.code;
    headByCode[h.code] = h;
  });

  const st = bundle.statutory || {};
  const byStructure = bundle.structures || {};
  const codes = Object.keys(byStructure);
  if (!codes.length) errors.push('Pay structure has no rows.');
  const defCode = bundle.defaultStructure || 'STD';
  if (codes.length && !byStructure[defCode]) {
    errors.push('The default structure ' + defCode + ' has no rows.');
  }
  codes.forEach((code) => {
    const v = validateStructureRows(byStructure[code], headByCode, st);
    v.errors.forEach((m) => errors.push('Structure ' + code + ': ' + m));
    v.warnings.forEach((m) => warnings.push('Structure ' + code + ': ' + m));
  });

  const numericKeys = ['PF_EMPLOYEE_RATE', 'PF_EMPLOYER_RATE', 'PF_BASIC_CEILING',
    'ESIC_EMPLOYEE_RATE', 'ESIC_EMPLOYER_RATE', 'ESIC_GROSS_LIMIT', 'ROUND_DECIMALS'];
  numericKeys.forEach((k) => {
    if (st[k] === undefined || st[k] === '') errors.push('Statutory setting ' + k + ' is missing.');
    else if (!isNum(st[k])) {
      errors.push('Statutory ' + k + ' = "' + st[k] + '" is not a number. A rate must be 12, never "12%" — otherwise it silently becomes zero.');
    }
  });
  if (yes(st.PF_APPLICABLE, 'Yes') && !isNum(st.EPS_EMPLOYER_RATE)) {
    warnings.push('EPS_EMPLOYER_RATE is missing or not a number — the PF ECR file needs it (8.33 is the placeholder).');
  }

  const codeKeys = ['PF_EMPLOYEE_CODE', 'PF_EMPLOYER_CODE', 'ESIC_EMPLOYEE_CODE', 'ESIC_EMPLOYER_CODE'];
  if (yes(st.PT_APPLICABLE, 'No')) codeKeys.push('PT_CODE');
  codeKeys.forEach((k) => {
    const c = safeString(st[k]).toUpperCase().trim();
    if (!c) { errors.push('Statutory ' + k + ' is blank.'); return; }
    if (!headByCode[c]) { errors.push('Statutory ' + k + ' = ' + c + ' does not exist in the Pay Head Master.'); return; }
    if (!headByCode[c].active) errors.push('Statutory ' + k + ' = ' + c + ' is deactivated.');
    const wantSeries = k.indexOf('EMPLOYER') >= 0 ? 'C' : 'D';
    if (headByCode[c].series !== wantSeries) {
      errors.push('Statutory ' + k + ' = ' + c + ' is a ' + headByCode[c].series + '-series head; it must be ' + wantSeries + '-series.');
    }
  });
  const pfBase = safeString(st.PF_BASE_CODE).toUpperCase().trim();
  if (!pfBase) errors.push('PF_BASE_CODE is blank — PF and every percent-of-Basic head would compute as zero.');

  const slabs = (bundle.ptSlabs || []).slice().sort((a, b) => num(a.from) - num(b.from));
  if (yes(st.PT_APPLICABLE, 'No')) {
    if (!slabs.length) errors.push('PT is on but there are no PT slabs — PT would compute as zero.');
    else {
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        if (s.to !== null && s.to !== '' && s.to !== undefined && num(s.to) < num(s.from)) {
          errors.push('PT slab ' + s.from + '-' + s.to + ' is inverted.');
        }
        if (i > 0) {
          const prev = slabs[i - 1];
          const prevOpen = prev.to === null || prev.to === '' || prev.to === undefined;
          if (prevOpen) errors.push('PT slab starting ' + prev.from + ' is open-ended but is not the last slab.');
          else if (num(s.from) > num(prev.to) + 1) errors.push('PT slab gap between ' + prev.to + ' and ' + s.from + '.');
          else if (num(s.from) <= num(prev.to)) errors.push('PT slabs overlap at ' + s.from + '.');
        }
      }
    }
  }
  if (!yes(st.PF_APPLICABLE, 'Yes')) warnings.push('PF is off for the whole establishment.');
  if (!yes(st.ESIC_APPLICABLE, 'Yes')) warnings.push('ESIC is off for the whole establishment.');
  return { ok: errors.length === 0, errors, warnings, info: { payHeads: heads.length, structures: codes.length, ptSlabs: slabs.length } };
}

export function nextHeadCode(series, existingCodes) {
  let n = 0;
  const p = String(series || 'E').toUpperCase();
  (existingCodes || []).forEach((c) => {
    if (String(c).toUpperCase().startsWith(p)) {
      const k = parseInt(String(c).slice(p.length), 10);
      if (k > n) n = k;
    }
  });
  return p + (n + 1);
}

/** C-series heads are never printed on a slip. E/D honor the on-payslip flag (DEF-16 / DEF-19). */
export function slipLines(lines) {
  return (lines || []).filter((l) => {
    if (l.series === 'C' || l.benefit) return false;
    if (l.onPayslip === false || l.onPayslip === 0) return false;
    return true;
  });
}
