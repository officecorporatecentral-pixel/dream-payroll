/** Who is paid this month, and the joiner warning. */
import { MONTH_NAMES, dateKey, daysInMonth, monthBounds, safeString } from './util.js';

export function statusIsExited(status, masters) {
  const name = safeString(status);
  const row = (masters || []).find((m) => m.kind === 'EMP_STATUS' && m.name === name);
  if (!row) return false;
  return String(row.attribute || '').toUpperCase() === 'EXITED';
}

/**
 * '' when the employee belongs in the month.
 * 'joined-after-month' is DEF-01: a December joiner is not paid in November.
 */
export function inclusionReason(emp, year, month, exited) {
  if (exited) return 'exited';
  const doj = dateKey(emp.dateOfJoining || emp.doj || '');
  if (doj == null) return 'no-doj';
  const bounds = monthBounds(Number(year), Number(month));
  if (doj > bounds.last) return 'joined-after-month';
  const dol = dateKey(emp.dateOfLeaving || emp.dol || '');
  if (dol != null && dol < bounds.first) return 'left-before-month';
  return '';
}

export function includeInPayroll(emp, year, month, exited) {
  return inclusionReason(emp, year, month, exited) === '';
}

export function selectPayrollEmployees(employees, year, month, masters) {
  return (employees || []).filter((e) => includeInPayroll(e, year, month, statusIsExited(e.empStatus || e.emp_status, masters)));
}

/**
 * Warning only — does not change pay. Post-month joiners are excluded before this runs;
 * the text is kept for a line that was forced in and zeroed.
 */
export function joinWarning(dojIso, month, year, payableDays, totalDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(dojIso).slice(0, 10));
  if (!m || !(month >= 1 && month <= 12)) return '';
  const key = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  const first = year * 10000 + month * 100 + 1;
  const last = year * 10000 + month * 100 + daysInMonth(month, year);
  const shown = m[3] + '-' + MONTH_NAMES[Number(m[2]) - 1].slice(0, 3) + '-' + m[1];
  if (key > last) {
    return 'Joined on ' + shown + ', after this month ends — not paid for this month.';
  }
  if (key > first && Number(payableDays) >= Number(totalDays)) {
    return 'Joined on ' + shown + ', during this month — enter the actual payable days (now the full month).';
  }
  return '';
}

/**
 * Masters offered on a form.
 * Inactive values are hidden from new records (DEF-05). An existing employee still
 * sees their current inactive value, labelled, so the record can be corrected.
 */
export function masterOptions(masters, kind, current) {
  const cur = safeString(current);
  return (masters || [])
    .filter((m) => m.kind === kind)
    .filter((m) => m.active || m.name === cur)
    .map((m) => ({
      name: m.name,
      kind: m.kind,
      attribute: m.attribute || '',
      active: !!m.active,
      label: m.active ? m.name : m.name + ' (no longer in the list)',
      offerForNew: !!m.active,
    }));
}

/** Options for a brand-new record: active rows only. */
export function mastersForNew(masters, kind) {
  return masterOptions(masters, kind, '').filter((m) => m.offerForNew);
}
