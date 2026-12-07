/** Financial year and year-to-date sums. FY starts in April unless configured otherwise. */
import { runId } from './util.js';

export function fyFor(year, month, fyStartMonth) {
  const s = Number(fyStartMonth) || 4;
  const startYear = month >= s ? year : year - 1;
  const endYear = s === 1 ? startYear : startYear + 1;
  return {
    startYear,
    startMonth: s,
    label: 'FY ' + startYear + (endYear !== startYear ? '-' + String(endYear).slice(-2) : ''),
  };
}

/** Run ids of the FY strictly before (year, month), oldest first. */
export function priorRunIds(year, month, fyStartMonth) {
  const fy = fyFor(year, month, fyStartMonth);
  const out = [];
  let y = fy.startYear;
  let m = fy.startMonth;
  while (y < year || (y === year && m < month)) {
    out.push(runId(m, y));
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

/**
 * regRows: { code, series, amount } already limited to prior finalized months.
 * current: { earnings, deductions, totals, period }
 */
export function sumYtd(regRows, sumRows, current, fy) {
  const byCode = {};
  let gross = 0;
  let ded = 0;
  let net = 0;
  let first = '';
  (regRows || []).forEach((r) => {
    if (r.series !== 'E' && r.series !== 'D') return;
    byCode[r.code] = (byCode[r.code] || 0) + (Number(r.amount) || 0);
  });
  (sumRows || []).forEach((r) => {
    gross += Number(r.gross) || 0;
    ded += Number(r.deductions) || 0;
    net += Number(r.netPayable) || 0;
    if (!first && r.period) first = r.period;
  });
  (current.earnings || []).forEach((x) => { byCode[x.code] = (byCode[x.code] || 0) + x.amount; });
  (current.deductions || []).forEach((x) => { byCode[x.code] = (byCode[x.code] || 0) + x.amount; });
  gross += current.totals.grossEarnings;
  ded += current.totals.totalDeductions;
  net += current.totals.netPayable;
  if (!first) first = current.period;
  return {
    byCode,
    gross,
    deductions: ded,
    net,
    label: fy.label + ' (' + first + ' to ' + current.period + ')',
    from: first,
    note: 'YTD counts only months processed in this system, from ' + first + '.',
  };
}
