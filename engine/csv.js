/** Minimal CSV parse and date coercion for employee import. */
import { safeString } from './util.js';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cur += '"'; i++; }
        else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

/** yyyy-mm-dd, or dd-mm-yyyy / dd/mm/yyyy. */
export function toIsoDate(s) {
  const t = safeString(s).trim();
  if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(t);
  if (!m) return '';
  return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
}

export function parseYes(v) {
  const s = safeString(v).trim().toLowerCase();
  return s === 'yes' || s === 'y' || s === '1' || s === 'true';
}

export const IMPORT_HEADERS = [
  'name', 'designation', 'department', 'work_location', 'leave_scheme', 'emp_status',
  'date_of_joining', 'date_of_birth', 'mobile', 'email', 'pan', 'aadhaar', 'ctc',
  'pf_eligible', 'esic_eligible', 'structure_code', 'gender', 'uan', 'esic_ip',
  'bank_name', 'account_no', 'ifsc', 'date_of_leaving', 'reason_for_leaving',
];

export function csvObjects(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { headers: [], records: [], error: 'The file is empty.' };
  const headers = rows[0].map((h) => safeString(h).trim().toLowerCase().replace(/\s+/g, '_'));
  if (headers.includes('employee_id') || headers.includes('employeeid')) {
    const filled = rows.slice(1).some((r) => {
      const i = headers.indexOf('employee_id') >= 0 ? headers.indexOf('employee_id') : headers.indexOf('employeeid');
      return safeString(r[i]).trim();
    });
    if (filled) return { headers, records: [], error: 'Employee ID is filled by the system. Leave that column out.' };
  }
  const records = rows.slice(1).map((r, idx) => {
    const o = { _line: idx + 2 };
    headers.forEach((h, i) => { o[h] = safeString(r[i]).trim(); });
    return o;
  });
  return { headers, records, error: '' };
}

export function recordToEmployee(rec) {
  return {
    name: rec.name || rec['name_(as_per_pan)'] || '',
    designation: rec.designation || '',
    department: rec.department || '',
    workLocation: rec.work_location || rec.worklocation || '',
    leaveScheme: rec.leave_scheme || rec.leavescheme || '',
    empStatus: rec.emp_status || rec.empstatus || rec.status || '',
    dateOfJoining: toIsoDate(rec.date_of_joining || rec.doj || ''),
    dateOfBirth: toIsoDate(rec.date_of_birth || rec.dob || ''),
    dateOfConfirmation: toIsoDate(rec.date_of_confirmation || ''),
    dateOfLeaving: toIsoDate(rec.date_of_leaving || ''),
    reasonForLeaving: rec.reason_for_leaving || '',
    mobile: rec.mobile || rec.mobile_number_1 || '',
    email: rec.email || '',
    pan: (rec.pan || rec.pan_number || '').toUpperCase(),
    aadhaar: (rec.aadhaar || rec.aadhar || rec.aadhar_number || '').replace(/\s+/g, ''),
    gender: rec.gender || '',
    ctc: rec.ctc === '' || rec.ctc === undefined ? 0 : Number(String(rec.ctc).replace(/,/g, '')),
    pfEligible: parseYes(rec.pf_eligible || rec.pf || ''),
    esicEligible: parseYes(rec.esic_eligible || rec.esic || ''),
    structureCode: (rec.structure_code || rec.structure || 'STD').toUpperCase(),
    uan: rec.uan || '',
    esicIp: rec.esic_ip || rec.esic_ip_no || '',
    bankName: rec.bank_name || rec.bank || '',
    accountNo: rec.account_no || rec.account || '',
    ifsc: (rec.ifsc || rec.ifsc_code || '').toUpperCase(),
    reportingManager: (rec.reporting_manager || '').toUpperCase(),
  };
}
