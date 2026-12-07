import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExtras, buildSlip, computeEmployeeMonth, filterEmployees, handbookHeads,
  includeInPayroll, masterOptions, mastersForNew, prorateCore, reserveAllowance,
  runTotals, selectPayrollEmployees, sessionMinutes, slipTitle, stdCfg, sumGross,
} from './index.js';

const masters = [
  { kind: 'EMP_STATUS', name: 'Confirmed', attribute: 'ACTIVE', active: true },
  { kind: 'EMP_STATUS', name: 'Resigned', attribute: 'EXITED', active: true },
  { kind: 'DEPARTMENT', name: 'Operations', attribute: '', active: false },
  { kind: 'DEPARTMENT', name: 'IT', attribute: '', active: true },
  { kind: 'DEPARTMENT', name: 'HR & Admin', attribute: '', active: true },
];

test('DEF-01 joiners after month end are excluded and pay zero', () => {
  const future = {
    employeeId: 'DRM-900', name: 'Future Joiner', empStatus: 'Confirmed', emp_status: 'Confirmed',
    dateOfJoining: '2026-12-02', ctc: 30000, pfEligible: false, esicEligible: false, structureCode: 'STD',
  };
  const during = { ...future, employeeId: 'DRM-901', dateOfJoining: '2026-11-15' };
  const ok = { ...future, employeeId: 'DRM-001', dateOfJoining: '2024-04-01' };
  assert.equal(includeInPayroll(future, 2026, 11, false), false);
  assert.equal(includeInPayroll(during, 2026, 11, false), true);
  assert.equal(includeInPayroll(ok, 2026, 11, false), true);
  const selected = selectPayrollEmployees([future, during, ok], 2026, 11, masters);
  assert.deepEqual(selected.map((e) => e.employeeId), ['DRM-901', 'DRM-001']);

  const forced = computeEmployeeMonth({
    employee: future, cfg: stdCfg(), payableDays: 30, totalDays: 30, hold: 0, extras: [],
    year: 2026, month: 11, exited: false,
  });
  assert.equal(forced.totals.grossEarnings, 0);
  assert.equal(forced.totals.netPayable, 0);
  assert.equal(forced.totals.payableDays, 0);
  assert.ok(forced.warnings.some((w) => /after this month ends/.test(w)));

  const exited = { ...ok, employeeId: 'DRM-013', empStatus: 'Resigned', emp_status: 'Resigned', dateOfLeaving: '2026-10-01' };
  assert.equal(includeInPayroll(exited, 2026, 11, true), false);
});

test('DEF-02 payable days 0 zeros fixed earnings and miscellaneous items', () => {
  const heads = handbookHeads().concat([
    { code: 'E4', series: 'E', headType: 'Miscellaneous', name: 'Diwali Bonus', active: true, onPayslip: true },
    { code: 'D4', series: 'D', headType: 'Miscellaneous', name: 'Advance Recovery', active: true, onPayslip: true },
    { code: 'E6', series: 'E', headType: 'Fixed', name: 'Conveyance', active: true, onPayslip: true },
  ]);
  const cfg = stdCfg(heads.slice(handbookHeads().length));
  cfg.structure = cfg.structure.concat([
    { code: 'E6', name: 'Conveyance', basis: 'FIXED', value: 1600, series: 'E' },
  ]);
  cfg.heads = heads;
  const base = prorateCore({ ctc: 90000, pfEligible: false, esicEligible: false }, cfg, 0, 30, 500);
  const withMisc = applyExtras(base, [
    { code: 'E4', amount: 5000 },
    { code: 'D4', amount: 500 },
  ], cfg, 500);
  assert.equal(withMisc.totals.payableDays, 0);
  assert.equal(withMisc.totals.grossEarnings, 0);
  assert.equal(withMisc.totals.totalDeductions, 0);
  assert.equal(withMisc.totals.netPay, 0);
  assert.equal(withMisc.totals.netPayable, 0);
  assert.equal(withMisc.totals.hold, 0);
  assert.ok(withMisc.earnings.every((e) => e.amount === 0));
  assert.ok(withMisc.deductions.every((d) => d.amount === 0));
  assert.equal(withMisc.errors.filter((e) => /negative/i.test(e)).length, 0);
  const bonus = withMisc.earnings.find((e) => e.code === 'E4');
  const recovery = withMisc.deductions.find((d) => d.code === 'D4');
  const conveyance = withMisc.earnings.find((e) => e.code === 'E6');
  assert.equal(bonus.amount, 0);
  assert.equal(recovery.amount, 0);
  assert.equal(conveyance.amount, 0);

  // Same items at full month still pay the bonus and do not recompute PF.
  const full = prorateCore({ ctc: 31800, pfEligible: true, esicEligible: false }, stdCfg([
    { code: 'E4', series: 'E', headType: 'Miscellaneous', name: 'Diwali Bonus', active: true },
    { code: 'D4', series: 'D', headType: 'Miscellaneous', name: 'Advance Recovery', active: true },
  ]), 30, 30, 0);
  const cfg2 = stdCfg([
    { code: 'E4', series: 'E', headType: 'Miscellaneous', name: 'Diwali Bonus', active: true },
    { code: 'D4', series: 'D', headType: 'Miscellaneous', name: 'Advance Recovery', active: true },
  ]);
  const t11 = applyExtras(full, [{ code: 'E4', amount: 5000 }, { code: 'D4', amount: 2000 }], cfg2, 0);
  assert.equal(t11.totals.grossEarnings, 35000);
  assert.equal(t11.deductions.find((d) => d.code === 'D1').amount, 1800);
  assert.equal(t11.totals.totalDeductions, 3800);
  assert.equal(t11.totals.netPayable, 31200);
});

test('DEF-03 slip month reads November 2026', () => {
  const slip = buildSlip({
    month: 11, year: 2026, status: 'Finalized',
    employee: { employeeId: 'DRM-011', name: 'Ajay Example', esicIp: '' },
    earnings: [{ code: 'E1', name: 'Basic Salary', amount: 8238 }],
    deductions: [{ code: 'D1', name: 'PF Employee Share', amount: 989 }],
    totals: { totalDays: 30, payableDays: 30, grossEarnings: 16476, totalDeductions: 1113, netPay: 15363, hold: 0, netPayable: 15363 },
  });
  assert.equal(slip.period, 'November 2026');
  assert.equal(slip.title, 'Salary Slip — November 2026');
  assert.equal(slipTitle(slip.period, false), 'Salary Slip — November 2026');
  assert.equal(slip.netLabel, 'Net Pay for November 2026');
  assert.equal(slip.period.includes('2026-11-01'), false);
  assert.equal(slip.title.includes('2026-11-01'), false);
});

test('DEF-04 list gross equals detail gross after a reopen-style recalc', () => {
  const before = [
    { employeeId: 'A', gross: 10000, deductions: 100, netPayable: 9900, hold: 0, employerCost: 100 },
    { employeeId: 'B', gross: 5000, deductions: 50, netPayable: 4950, hold: 0, employerCost: 50 },
  ];
  const frozenList = sumGross(before);
  const frozenDetail = runTotals(before).gross;
  assert.equal(frozenList, frozenDetail);
  // Reopen keeps the same lines, so the two views still agree.
  const reopened = before.map((l) => ({ ...l }));
  assert.equal(sumGross(reopened), runTotals(reopened).gross);
  // A recalc changes one line. Both views read the new sum, not a stale header.
  reopened[0] = { ...reopened[0], gross: 8000, netPayable: 7900 };
  const listGross = sumGross(reopened);
  const detailGross = runTotals(reopened).gross;
  assert.equal(listGross, detailGross);
  assert.equal(listGross, 13000);
  assert.notEqual(listGross, frozenList);
});

test('DEF-05 inactive masters are not offered for new records', () => {
  const add = mastersForNew(masters, 'DEPARTMENT');
  assert.deepEqual(add.map((m) => m.name), ['IT', 'HR & Admin']);
  assert.equal(add.some((m) => m.name === 'Operations'), false);
  const edit = masterOptions(masters, 'DEPARTMENT', 'Operations');
  const ops = edit.find((m) => m.name === 'Operations');
  assert.ok(ops);
  assert.equal(ops.label, 'Operations (no longer in the list)');
  assert.equal(ops.offerForNew, false);
  assert.equal(edit.filter((m) => m.offerForNew).some((m) => m.name === 'Operations'), false);
});

test('DEF-06 session timeout of 2 minutes is honored', () => {
  assert.equal(sessionMinutes(2), 2);
  assert.equal(sessionMinutes(5), 5);
  assert.equal(sessionMinutes(60), 60);
  assert.equal(sessionMinutes(''), 60);
  assert.equal(sessionMinutes(0), 60);
});

test('DEF-16 ESIC IP line is present even when blank', () => {
  const slip = buildSlip({
    month: 11, year: 2026, status: 'Draft',
    employee: { employeeId: 'DRM-001', name: 'No Esic', esicIp: '' },
    earnings: [], deductions: [],
    totals: { totalDays: 30, payableDays: 30, grossEarnings: 0, totalDeductions: 0, netPay: 0, hold: 0, netPayable: 0 },
  });
  assert.ok(Object.prototype.hasOwnProperty.call(slip.employee, 'esicIp'));
  assert.equal(slip.employee.esicIp, '');
});

test('DEF-18 exact employee id does not prefix-match', () => {
  const list = [];
  for (let i = 1; i <= 12; i++) {
    list.push({ employeeId: 'DEMO-' + String(i).padStart(3, '0'), name: 'Person ' + i });
  }
  list.push({ employeeId: 'DEMO-0010', name: 'Prefix trap' });
  const hit = filterEmployees(list, 'DEMO-001');
  assert.equal(hit.length, 1);
  assert.equal(hit[0].employeeId, 'DEMO-001');
  const many = filterEmployees(list, 'person');
  assert.ok(many.length > 1);
});

test('test-email cap never allows more than the remaining room', () => {
  assert.equal(reserveAllowance(0, 50, 100), 50);
  assert.equal(reserveAllowance(90, 50, 100), 10);
  assert.equal(reserveAllowance(100, 5, 100), 0);
  assert.equal(reserveAllowance(40, 0, 100), 0);
});

test('hold above net is capped and negative misc blocks', () => {
  const cfg = stdCfg([
    { code: 'D4', series: 'D', headType: 'Miscellaneous', name: 'Advance Recovery', active: true },
  ]);
  const full = prorateCore({ ctc: 18000, pfEligible: true, esicEligible: true }, cfg, 30, 30, 999999);
  assert.equal(full.totals.hold, full.totals.netPay);
  assert.equal(full.totals.netPayable, 0);
  const over = applyExtras(
    prorateCore({ ctc: 18000, pfEligible: true, esicEligible: true }, cfg, 30, 30, 0),
    [{ code: 'D4', amount: 100000 }],
    cfg,
    0,
  );
  assert.ok(over.errors.some((e) => /negative/i.test(e)));
});
