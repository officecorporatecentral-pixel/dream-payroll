import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPENDIX_D } from './golden.js';
import {
  amountInWords, computeStructureCore, daysInMonth, denominatorFor, formatMoney,
  handbookHeads, handbookStatutory, periodLabel, prorateCore, stdCfg, structureOrderErrors,
  validateConfig,
} from './index.js';

function earnMap(r) {
  const m = {};
  r.earnings.forEach((e) => { m[e.code] = e.amount; });
  return m;
}
function ded(r, code) {
  return (r.deductions.find((d) => d.code === code) || {}).amount;
}
function er(r, code) {
  return (r.employerContrib.find((d) => d.code === code) || {}).amount;
}

test('appendix D full-month golden figures', () => {
  const cfg = stdCfg();
  let gross = 0;
  let dedSum = 0;
  let net = 0;
  let inPay = 0;
  for (const row of APPENDIX_D) {
    const r = computeStructureCore({ ctc: row.ctc, pfEligible: row.pf, esicEligible: row.esic }, cfg);
    const e = earnMap(r);
    assert.equal(e.E1, row.basic, row.id + ' basic');
    assert.equal(e.E2, row.hra, row.id + ' hra');
    assert.equal(e.E3, row.pli, row.id + ' pli');
    assert.equal(r.totals.grossEarnings, row.gross, row.id + ' gross');
    assert.equal(ded(r, 'D1'), row.pfEmp, row.id + ' pf emp');
    assert.equal(ded(r, 'D2'), row.esicEmp, row.id + ' esic emp');
    assert.equal(r.totals.totalDeductions, row.ded, row.id + ' deductions');
    assert.equal(r.totals.netPay, row.net, row.id + ' net');
    assert.equal(er(r, 'C1'), row.pfEr, row.id + ' pf er');
    assert.equal(er(r, 'C2'), row.esicEr, row.id + ' esic er');
    assert.equal(r.errors.length, 0, row.id + ' errors ' + r.errors.join('; '));
    if (row.inPay) {
      inPay++;
      gross += row.gross;
      dedSum += row.ded;
      net += row.net;
    }
  }
  assert.equal(inPay, 45);
  assert.equal(gross, 1316328);
  assert.equal(dedSum, 36166);
  assert.equal(net, 1280162);
});

test('appendix E scenarios', () => {
  const cfg = stdCfg();
  const t1 = prorateCore({ ctc: 31800, pfEligible: true, esicEligible: false }, cfg, 30, 30, 0);
  assert.deepEqual(earnMap(t1), { E1: 15000, E2: 6000, E3: 9000 });
  assert.equal(t1.totals.grossEarnings, 30000);
  assert.equal(ded(t1, 'D1'), 1800);
  assert.equal(t1.totals.netPayable, 28200);
  assert.equal(er(t1, 'C1'), 1800);

  const t2 = prorateCore({ ctc: 31800, pfEligible: true, esicEligible: false }, cfg, 15, 30, 0);
  assert.deepEqual(earnMap(t2), { E1: 7500, E2: 3000, E3: 4500 });
  assert.equal(t2.totals.grossEarnings, 15000);
  assert.equal(ded(t2, 'D1'), 900);
  assert.equal(t2.totals.netPayable, 14100);

  const t3 = prorateCore({ ctc: 31800, pfEligible: true, esicEligible: false }, cfg, 30, 30, 2000);
  assert.equal(t3.totals.netPay, 28200);
  assert.equal(t3.totals.hold, 2000);
  assert.equal(t3.totals.netPayable, 26200);

  const t4 = prorateCore({ ctc: 18000, pfEligible: true, esicEligible: true }, cfg, 30, 30, 0);
  assert.deepEqual(earnMap(t4), { E1: 8238, E2: 3295, E3: 4943 });
  assert.equal(t4.totals.grossEarnings, 16476);
  assert.equal(ded(t4, 'D1'), 989);
  assert.equal(ded(t4, 'D2'), 124);
  assert.equal(t4.totals.netPayable, 15363);
  assert.equal(er(t4, 'C2'), 535);

  const t5 = prorateCore({ ctc: 18000, pfEligible: true, esicEligible: true }, cfg, 20, 30, 0);
  assert.deepEqual(earnMap(t5), { E1: 5492, E2: 2197, E3: 3295 });
  assert.equal(t5.totals.grossEarnings, 10984);
  assert.equal(ded(t5, 'D1'), 659);
  assert.equal(ded(t5, 'D2'), 82);
  assert.equal(t5.totals.netPayable, 10243);
  assert.equal(er(t5, 'C1'), 659);
  assert.equal(er(t5, 'C2'), 357);

  const t6 = computeStructureCore({ ctc: 25000, pfEligible: true, esicEligible: true }, cfg);
  assert.equal(t6.totals.grossEarnings, 23584);
  assert.equal(ded(t6, 'D2'), 0);
  assert.equal(er(t6, 'C2'), 0);
  assert.ok(t6.warnings.some((w) => /ESIC limit/.test(w)));
  // Original engine: rounded heads can land 1 or 2 rupees under the input CTC.
  // The original warns only when the gap is greater than 2. Kept on purpose.
  assert.equal(t6.totals.ctc, 24999);
  const both = computeStructureCore({ ctc: 22000, pfEligible: true, esicEligible: true }, cfg);
  assert.equal(both.totals.grossEarnings + both.totals.employerCost, 21998);

  const t7 = prorateCore({ ctc: 40000, pfEligible: true, esicEligible: false }, cfg, 30, 30, 0);
  assert.deepEqual(earnMap(t7), { E1: 19100, E2: 7640, E3: 11460 });
  assert.equal(t7.totals.grossEarnings, 38200);
  assert.equal(ded(t7, 'D1'), 1800);
  assert.equal(t7.totals.netPayable, 36400);

  const cs01 = {
    structure: [
      { code: 'E1', name: 'Basic Salary', basis: 'PCT_OF_GROSS', value: 40, series: 'E' },
      { code: 'E5', name: 'Special Allowance', basis: 'BALANCE', value: '', series: 'E' },
      { code: 'C3', name: 'Accommodation', basis: 'FIXED', value: 2000, series: 'C' },
    ],
    statutory: handbookStatutory(),
    ptSlabs: [],
    headNames: { E1: 'Basic Salary', E5: 'Special Allowance', C3: 'Accommodation', D1: 'PF', D2: 'ESIC', D3: 'PT', C1: 'PF ER', C2: 'ESIC ER' },
    heads: handbookHeads().concat([{ code: 'E5', series: 'E', name: 'Special Allowance', active: true }, { code: 'C3', series: 'C', name: 'Accommodation', active: true }]),
  };
  const t8 = prorateCore({ ctc: 32000, pfEligible: false, esicEligible: false }, cs01, 30, 30, 0);
  assert.equal(earnMap(t8).E1, 12000);
  assert.equal(earnMap(t8).E5, 18000);
  assert.equal(t8.totals.grossEarnings, 30000);
  assert.equal(t8.totals.netPayable, 30000);
  assert.equal(er(t8, 'C3'), 2000);
  assert.ok(t8.warnings.some((w) => /PF not deducted/.test(w)));

  const t9 = prorateCore({ ctc: 32000, pfEligible: false, esicEligible: false }, cs01, 15, 30, 0);
  assert.equal(earnMap(t9).E1, 6000);
  assert.equal(earnMap(t9).E5, 9000);
  assert.equal(er(t9, 'C3'), 1000);
  assert.equal(t9.totals.netPayable, 15000);

  const t10 = prorateCore({ ctc: 30000, pfEligible: false, esicEligible: false }, cfg, 31, 30, 0);
  assert.equal(t10.totals.payableDays, 30);
  assert.equal(t10.totals.grossEarnings, 30000);
  assert.ok(t10.warnings.some((w) => /capped/.test(w)));
});

test('amount in words and indian grouping', () => {
  assert.equal(amountInWords(28200), 'Rupees Twenty Eight Thousand Two Hundred Only');
  assert.equal(amountInWords(1316328), 'Rupees Thirteen Lakh Sixteen Thousand Three Hundred Twenty Eight Only');
  assert.equal(amountInWords(0), 'Rupees Zero Only');
  assert.equal(formatMoney(1234567), '12,34,567');
  assert.equal(formatMoney(150000), '1,50,000');
});

test('days in month and denominator', () => {
  assert.equal(daysInMonth(11, 2026), 30);
  assert.equal(daysInMonth(12, 2026), 31);
  assert.equal(daysInMonth(2, 2027), 28);
  assert.equal(daysInMonth(2, 2028), 29);
  assert.equal(denominatorFor(11, 2026, '').days, 30);
  assert.equal(denominatorFor(11, 2026, 31).days, 31);
  assert.ok(denominatorFor(11, 2026, 27).error);
});

test('period label is a month name, not an ISO date', () => {
  assert.equal(periodLabel(11, 2026), 'November 2026');
  assert.equal(periodLabel(1, 2026), 'January 2026');
});

test('structure order and config validator', () => {
  assert.equal(structureOrderErrors([
    { code: 'E1', basis: 'PCT_OF_BASIC', value: 50, series: 'E' },
    { code: 'E2', basis: 'BALANCE', value: '', series: 'E' },
  ], 'E1').length, 1);
  assert.equal(structureOrderErrors([
    { code: 'E1', basis: 'BALANCE', value: '', series: 'E' },
    { code: 'E2', basis: 'PCT_OF_BASIC', value: 40, series: 'E' },
  ], 'E1').length, 1);
  const heads = handbookHeads();
  const ok = validateConfig({
    heads,
    structures: { STD: stdCfg().structure },
    statutory: handbookStatutory(),
    ptSlabs: [],
    defaultStructure: 'STD',
  });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  const bad = validateConfig({
    heads,
    structures: { STD: stdCfg().structure },
    statutory: { ...handbookStatutory(), PF_EMPLOYEE_RATE: '12%' },
    ptSlabs: [],
    defaultStructure: 'STD',
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /12%/.test(e)));
});
