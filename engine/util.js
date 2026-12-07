/** Small pure helpers shared by the payroll engine. */

export function safeString(v) {
  if (v === null || v === undefined) return '';
  return String(v);
}

export function num(v) {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

/** Nearest rupee (or decimal places) using the same half-up rule as the original engine. */
export function round(x, dec) {
  const f = 10 ** (dec || 0);
  return Math.round((Number(x) || 0) * f) / f;
}

/** Yes/No config read. Blank falls back to `dflt`. */
export function yes(v, dflt) {
  const s = v === undefined || v === null || v === '' ? dflt : v;
  return String(s).trim().toLowerCase() === 'yes';
}

export function isNum(v) {
  if (v === '' || v === null || v === undefined) return false;
  return !Number.isNaN(Number(v));
}

export function normName(s) {
  return safeString(s).replace(/\s+/g, ' ').trim().toLowerCase();
}

export const BASES = ['PCT_OF_GROSS', 'PCT_OF_CTC', 'PCT_OF_BASIC', 'FIXED', 'BALANCE'];

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function runId(month, year) {
  const m = Number(month);
  return 'RUN-' + year + '-' + (m < 10 ? '0' + m : String(m));
}

export function parseRunId(id) {
  const m = /^RUN-(\d{4})-(\d{2})$/.exec(safeString(id));
  return m ? { year: Number(m[1]), month: Number(m[2]) } : { year: 0, month: 0 };
}

/** "November 2026" — never an ISO date. */
export function periodLabel(month, year) {
  const m = Number(month);
  return (m >= 1 && m <= 12 ? MONTH_NAMES[m - 1] : '?') + ' ' + year;
}

export function daysInMonth(month, year) {
  return new Date(Number(year), Number(month), 0).getDate();
}

export const DENOMINATORS = [30, 31, 28, 29];

export function denominatorFor(month, year, chosen) {
  if (chosen === undefined || chosen === null || chosen === '') {
    return { days: daysInMonth(month, year), error: '' };
  }
  const n = Number(chosen);
  if (!DENOMINATORS.includes(n)) {
    return { days: 0, error: 'Days in month must be 30, 31, 28 or 29 (got "' + chosen + '").' };
  }
  return { days: n, error: '' };
}

export function dateKey(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(iso).slice(0, 10));
  if (!m) return null;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

export function monthBounds(year, month) {
  const last = daysInMonth(month, year);
  return {
    first: year * 10000 + month * 100 + 1,
    last: year * 10000 + month * 100 + last,
    days: last,
  };
}

/** Display dd-MMM-yyyy. */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(iso).slice(0, 10));
  if (!m) return safeString(iso);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return m[3] + '-' + mon[Number(m[2]) - 1] + '-' + m[1];
}

export function slipTitle(period, withYtd) {
  return (withYtd ? 'Salary Slip with Year-to-Date' : 'Salary Slip') + ' — ' + period;
}

export function payslipFileName(employeeId, name, run) {
  const ym = typeof run === 'string' ? parseRunId(run) : run;
  const clean = safeString(name).replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const mm = ym.month < 10 ? '0' + ym.month : String(ym.month);
  return safeString(employeeId) + ' ' + clean + ' ' + ym.year + '-' + mm + '.pdf';
}

export function folderPathFor(run, period) {
  const ym = typeof run === 'string' ? parseRunId(run) : run;
  const mm = ym.month < 10 ? '0' + ym.month : String(ym.month);
  const monthName = safeString(period).split(' ')[0] || MONTH_NAMES[(ym.month || 1) - 1];
  return 'Payslips/' + ym.year + '-' + mm + ' ' + monthName;
}

/** Stable shard index so a resume hits the same runner. */
export function shardOf(employeeId, shards) {
  const n = Math.max(1, Number(shards) || 1);
  let h = 2166136261;
  const s = safeString(employeeId);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % n;
}

/**
 * Session length in minutes. The old app silently treated anything under 5 as 60,
 * so a 2-minute setting never expired (DEF-06). Values from 1 upward are honored.
 */
export function sessionMinutes(value) {
  if (value === '' || value === null || value === undefined) return 60;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return 60;
  if (n > 720) return 720;
  return Math.floor(n);
}

/** Indian grouping, rupees, no symbol. 1234567 -> "12,34,567". */
export function formatMoney(n) {
  let v = Math.round(Number(n) || 0);
  const neg = v < 0;
  let s = String(Math.abs(v));
  let last3 = s.slice(-3);
  let rest = s.slice(0, -3);
  if (rest) last3 = ',' + last3;
  rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '-' : '') + rest + last3;
}

/** "1234567890" -> "XXXXXX7890". */
export function maskAccount(a) {
  const s = safeString(a).replace(/\s+/g, '');
  if (s.length <= 4) return s;
  return 'X'.repeat(s.length - 4) + s.slice(-4);
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(x) {
  return x < 20 ? ONES[x] : (TENS[Math.floor(x / 10)] + (x % 10 ? ' ' + ONES[x % 10] : ''));
}
function threeDigits(x) {
  const h = Math.floor(x / 100);
  const r = x % 100;
  return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? twoDigits(r) : '');
}

/** 28200 -> "Rupees Twenty Eight Thousand Two Hundred Only". */
export function amountInWords(amount) {
  let n = Math.round(Math.abs(Number(amount) || 0));
  if (n === 0) return 'Rupees Zero Only';
  const parts = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thou = Math.floor(n / 1000); n %= 1000;
  if (crore) {
    const words = crore > 99
      ? amountInWords(crore).replace(/^Rupees |\sOnly$/g, '')
      : twoDigits(crore);
    parts.push(words + ' Crore');
  }
  if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
  if (thou) parts.push(twoDigits(thou) + ' Thousand');
  if (n) parts.push(threeDigits(n));
  return 'Rupees ' + parts.join(' ') + ' Only';
}

export function sumGross(lines) {
  return round(lines.reduce((s, l) => s + num(l.gross), 0), 0);
}

export function sumField(lines, field) {
  return round(lines.reduce((s, l) => s + num(l[field]), 0), 0);
}

/**
 * How many test-mode emails may still be sent.
 * `sent` is the lifetime counter, `cap` is TEST_EMAIL_CAP.
 */
export function reserveAllowance(sent, requested, cap) {
  const room = Math.max(0, num(cap) - num(sent));
  return Math.min(Math.max(0, num(requested)), room);
}
