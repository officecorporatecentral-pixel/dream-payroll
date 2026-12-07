/** Miscellaneous items and paste parsing. PF/ESIC are not recomputed on misc earnings. */
import { num, round, safeString } from './util.js';

export const MAX_MISC_AMOUNT = 10000000;

/**
 * Payable days of 0 clears every earning, deduction, benefit and misc item (DEF-02).
 * A leftover misc deduction must not produce a negative net.
 */
export function applyZeroDays(r, items, cfg) {
  const out = structuredClone(r);
  const heads = {};
  ((cfg && cfg.heads) || []).forEach((h) => { heads[h.code] = h; });
  (items || []).forEach((it) => {
    const h = heads[it.code];
    if (!h) return;
    const line = { code: h.code, name: h.name, amount: 0, misc: true };
    if (h.series === 'E') out.earnings.push(line);
    else if (h.series === 'D') out.deductions.push(line);
  });
  out.earnings.forEach((e) => { e.amount = 0; });
  out.deductions.forEach((d) => { d.amount = 0; });
  out.employerContrib.forEach((c) => { c.amount = 0; });
  out.totals.grossEarnings = 0;
  out.totals.totalDeductions = 0;
  out.totals.netPay = 0;
  out.totals.hold = 0;
  out.totals.netPayable = 0;
  out.totals.employerCost = 0;
  out.totals.payableDays = 0;
  out.errors = (out.errors || []).filter((e) => !/negative/i.test(e));
  return out;
}

/**
 * Add misc earnings to gross and misc deductions to deductions.
 * When payable days are 0, everything is forced to zero instead.
 */
export function applyExtras(r, items, cfg, rawHold) {
  if (!items || !items.length) {
    if (r && r.totals && num(r.totals.payableDays) === 0) return applyZeroDays(r, [], cfg);
    return r;
  }
  if (r && r.totals && num(r.totals.payableDays) === 0) return applyZeroDays(r, items, cfg);

  const dec = num((cfg.statutory || {}).ROUND_DECIMALS);
  const heads = {};
  (cfg.heads || []).forEach((h) => { heads[h.code] = h; });
  const out = structuredClone(r);
  items.forEach((it) => {
    const h = heads[it.code];
    const amt = round(Number(it.amount) || 0, dec);
    if (!amt) return;
    if (!h) { out.errors.push('Miscellaneous item ' + it.code + ' is not a pay head.'); return; }
    const line = { code: h.code, name: h.name, amount: amt, misc: true };
    if (h.series === 'E') out.earnings.push(line);
    else if (h.series === 'D') out.deductions.push(line);
    else out.errors.push('Miscellaneous item ' + it.code + ' is a ' + h.series + '-series head; only E or D may be entered monthly.');
  });
  let gross = 0;
  let ded = 0;
  out.earnings.forEach((e) => { gross += e.amount; });
  out.deductions.forEach((d) => { ded += d.amount; });
  const net = round(gross - ded, dec);
  let hold = num(rawHold === undefined ? out.totals.hold : rawHold);
  if (hold < 0) hold = 0;
  if (net < 0) {
    out.errors.push('Net pay is negative (' + net + ') after miscellaneous deductions.');
    hold = 0;
  } else if (hold > net) hold = net;
  out.totals.grossEarnings = round(gross, dec);
  out.totals.totalDeductions = round(ded, dec);
  out.totals.netPay = net;
  out.totals.hold = round(hold, dec);
  out.totals.netPayable = round(net - hold, dec);
  return out;
}

export function parsePaste(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return { layout: '', rows: [], error: 'Paste the header row and at least one data row.' };
  const sep = lines[0].indexOf('\t') > -1 ? '\t' : ',';
  function cells(l) {
    // Small CSV/TSV split that honors double quotes.
    const out = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (ch === '"') { q = !q; continue; }
      if (ch === sep && !q) { out.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  const head = cells(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ' '));
  function col(names) {
    for (let i = 0; i < head.length; i++) if (names.includes(head[i])) return i;
    return -1;
  }
  const cId = col(['employee id', 'emp id', 'employee code']);
  if (cId === -1) return { layout: '', rows: [], error: 'The first row must contain an "Employee ID" column.' };
  const cPay = col(['payable days', 'payable']);
  const cHold = col(['hold', 'hold amount']);
  const cCode = col(['code', 'pay head code', 'head code']);
  const cAmt = col(['amount']);
  const cName = col(['name', 'employee name', 'name (as per pan)']);
  const layout = (cCode > -1 && cAmt > -1) ? 'misc' : (cPay > -1 ? 'attendance' : '');
  if (!layout) {
    return { layout: '', rows: [], error: 'Could not tell the layout. Attendance needs "Payable Days"; miscellaneous needs "Code" and "Amount".' };
  }
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const c = cells(lines[i]);
    const row = { line: i + 1, employeeId: (c[cId] || '').toUpperCase(), name: cName > -1 ? (c[cName] || '') : '' };
    if (layout === 'attendance') {
      row.payableDays = c[cPay] === undefined ? '' : String(c[cPay]).replace(/,/g, '');
      row.hold = (cHold > -1 && c[cHold] !== undefined && c[cHold] !== '') ? String(c[cHold]).replace(/,/g, '') : null;
    } else {
      row.code = (c[cCode] || '').toUpperCase();
      row.amount = (c[cAmt] || '').replace(/,/g, '');
    }
    rows.push(row);
  }
  return { layout, rows, error: '' };
}

export function validatePaste(parsed, lines, current, miscHeads, cap) {
  const byId = {};
  const changes = [];
  const errors = [];
  const seen = {};
  lines.forEach((l) => { byId[l.employeeId] = l; });
  parsed.rows.forEach((r) => {
    const where = 'Row ' + r.line + ' (' + (r.employeeId || 'no ID') + '): ';
    const l = byId[r.employeeId];
    if (!r.employeeId) { errors.push(where + 'Employee ID is blank.'); return; }
    if (!l) { errors.push(where + 'not in this payroll month.'); return; }
    if (parsed.layout === 'attendance') {
      if (seen[r.employeeId]) { errors.push(where + 'appears twice.'); return; }
      seen[r.employeeId] = true;
      const pd = Number(r.payableDays);
      if (r.payableDays === '' || Number.isNaN(pd) || pd < 0) {
        errors.push(where + 'Payable Days "' + r.payableDays + '" is not a number.');
        return;
      }
      if (pd > cap) { errors.push(where + 'Payable Days ' + pd + ' is more than ' + cap + ' (days in month).'); return; }
      let hold = l.hold;
      if (r.hold !== null) {
        hold = Number(r.hold);
        if (Number.isNaN(hold) || hold < 0) { errors.push(where + 'Hold "' + r.hold + '" is not a number.'); return; }
      }
      if (pd !== l.payableDays || hold !== l.hold) {
        changes.push({
          employeeId: r.employeeId, name: l.name, field: 'attendance',
          from: l.payableDays + ' days / hold ' + l.hold, to: pd + ' days / hold ' + hold,
          payableDays: pd, hold,
        });
      }
    } else {
      const key = r.employeeId + '|' + r.code;
      if (seen[key]) { errors.push(where + r.code + ' appears twice for this employee.'); return; }
      seen[key] = true;
      if (!miscHeads[r.code]) {
        errors.push(where + 'Code "' + r.code + '" is not an active Miscellaneous earning or deduction.');
        return;
      }
      const amt = Number(r.amount);
      if (r.amount === '' || Number.isNaN(amt) || amt < 0) {
        errors.push(where + 'Amount "' + r.amount + '" is not a number.');
        return;
      }
      if (amt > MAX_MISC_AMOUNT) { errors.push(where + 'Amount ' + amt + ' looks too large.'); return; }
      let was = 0;
      (current[r.employeeId] || []).forEach((it) => { if (it.code === r.code) was = it.amount; });
      if (amt !== was) {
        changes.push({
          employeeId: r.employeeId, name: l.name, field: r.code + ' ' + miscHeads[r.code].name,
          from: was, to: amt, code: r.code, amount: amt,
        });
      }
    }
  });
  return { changes, errors };
}

export function cleanExtras(items, miscHeads) {
  const clean = [];
  const errors = [];
  const seen = {};
  (items || []).forEach((it) => {
    const code = safeString(it.code).toUpperCase();
    const amt = safeString(it.amount) === '' ? 0 : Number(it.amount);
    if (!code) return;
    if (seen[code]) { errors.push(code + ' entered twice.'); return; }
    seen[code] = true;
    if (!miscHeads[code]) { errors.push(code + ' is not an active Miscellaneous earning or deduction.'); return; }
    if (Number.isNaN(amt) || amt < 0) { errors.push(code + ': amount must be a number of 0 or more.'); return; }
    if (amt > MAX_MISC_AMOUNT) { errors.push(code + ': amount looks too large.'); return; }
    if (amt > 0) clean.push({ code, amount: amt });
  });
  return { clean, errors };
}
