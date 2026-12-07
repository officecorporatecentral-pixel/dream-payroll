/** One employee for one month: eligibility, proration, misc items, slip view. */
import { computeStructureCore, prorateCore, slipLines } from './compute.js';
import { applyExtras, applyZeroDays } from './extras.js';
import { inclusionReason, joinWarning } from './eligibility.js';
import {
  amountInWords, formatDate, formatMoney, maskAccount, num, periodLabel, slipTitle, sumField, sumGross,
} from './util.js';

export function computeEmployeeMonth({
  employee, cfg, payableDays, totalDays, hold, extras, year, month, exited,
}) {
  const emp = employee || {};
  const reason = inclusionReason(
    { dateOfJoining: emp.dateOfJoining || emp.doj, dateOfLeaving: emp.dateOfLeaving || emp.dol },
    year, month, !!exited,
  );
  let pd = payableDays;
  let h = hold;
  if (reason === 'joined-after-month' || reason === 'exited' || reason === 'left-before-month' || reason === 'no-doj') {
    pd = 0;
    h = 0;
  }
  const input = {
    ctc: num(emp.ctc),
    pfEligible: !!(emp.pfEligible ?? emp.pf_eligible),
    esicEligible: !!(emp.esicEligible ?? emp.esic_eligible),
  };
  let result = prorateCore(input, cfg, pd, totalDays, h);
  if (num(result.totals.payableDays) === 0) result = applyZeroDays(result, extras, cfg);
  else result = applyExtras(result, extras, cfg, h);

  const jw = joinWarning(emp.dateOfJoining || emp.doj, month, year, result.totals.payableDays, totalDays);
  if (jw && !result.warnings.includes(jw)) result.warnings.push(jw);
  if (reason === 'joined-after-month') {
    result.excluded = true;
    result.exclusion = reason;
  }
  result.structure = emp.structureCode || emp.structure || '';
  return result;
}

/** List gross and detail gross are the same sum (DEF-04). */
export function runTotals(lines) {
  return {
    employees: lines.length,
    gross: sumGross(lines),
    deductions: sumField(lines, 'deductions'),
    netPayable: sumField(lines, 'netPayable'),
    hold: sumField(lines, 'hold'),
    employerCost: sumField(lines, 'employerCost'),
  };
}

/**
 * Slip view model. `period` is "November 2026" (DEF-03).
 * ESIC IP is always present, blank when the employee has none (DEF-16).
 */
export function buildSlip(opts) {
  const period = opts.period || periodLabel(opts.month, opts.year);
  const emp = opts.employee || {};
  const earnings = slipLines(opts.earnings || []);
  const deductions = slipLines((opts.deductions || []).filter((d) => d.amount || d.misc));
  const totals = opts.totals || {};
  const ytd = opts.ytd || null;
  return {
    period,
    title: slipTitle(period, !!ytd),
    netLabel: 'Net Pay for ' + period,
    status: opts.status || 'Draft',
    frozen: opts.status === 'Finalized',
    draft: opts.status !== 'Finalized',
    company: opts.company || {},
    employee: {
      employeeId: emp.employeeId || emp.employee_id || '',
      name: emp.name || '',
      designation: emp.designation || '',
      department: emp.department || '',
      dateOfJoining: formatDate(emp.dateOfJoining || emp.doj || ''),
      location: emp.location || emp.workLocation || emp.work_location || '',
      pan: emp.pan || '',
      uan: emp.uan || '',
      esicIp: emp.esicIp || emp.esic_ip || '',
      bankName: emp.bankName || emp.bank_name || '',
      accountMasked: maskAccount(emp.accountNo || emp.account_no || ''),
    },
    totalDays: totals.totalDays,
    payableDays: totals.payableDays,
    earnings,
    deductions,
    totals: {
      grossEarnings: num(totals.grossEarnings),
      totalDeductions: num(totals.totalDeductions),
      netPay: num(totals.netPay),
      hold: num(totals.hold),
      netPayable: num(totals.netPayable),
    },
    money: {
      gross: formatMoney(totals.grossEarnings),
      deductions: formatMoney(totals.totalDeductions),
      netPayable: formatMoney(totals.netPayable),
    },
    words: amountInWords(totals.netPayable),
    ytd,
  };
}

export { computeStructureCore };
