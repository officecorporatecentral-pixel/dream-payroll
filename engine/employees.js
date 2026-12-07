/** Employee validation, search, and the standard statutory bundle used by tests and seed. */
import { safeString } from './util.js';

export function looksLikeEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeString(s));
}
export function looksLikePan(s) {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(safeString(s).toUpperCase());
}
export function looksLikeAadhaar(s) {
  return /^[0-9]{12}$/.test(safeString(s).replace(/\s+/g, ''));
}
export function looksLikeMobile(s) {
  return /^[6-9][0-9]{9}$/.test(safeString(s).replace(/\s+/g, ''));
}
export function looksLikeIfsc(s) {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(safeString(s).toUpperCase());
}
export function looksLikeTan(s) {
  return /^[A-Z]{4}[0-9]{5}[A-Z]$/.test(safeString(s).toUpperCase());
}

function parseIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(s).slice(0, 10));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return d;
}

function yearsBetween(from, to) {
  let y = to.getUTCFullYear() - from.getUTCFullYear();
  const md = to.getUTCMonth() - from.getUTCMonth();
  if (md < 0 || (md === 0 && to.getUTCDate() < from.getUTCDate())) y--;
  return y;
}

/**
 * Blocks a save. `ctx.masters`, `ctx.structures` [{code, active}],
 * `ctx.others` [{employeeId, pan, aadhaar, reportingManager}], `ctx.existingId`,
 * `ctx.currentStructure`.
 */
export function validateEmployee(rec, ctx) {
  const errors = [];
  const warnings = [];
  ctx = ctx || {};
  const masters = ctx.masters || [];
  const existingId = safeString(rec.employeeId || ctx.existingId).toUpperCase();

  const mandatory = [
    ['name', 'Name'],
    ['designation', 'Designation'],
    ['department', 'Department'],
    ['workLocation', 'Work Location'],
    ['leaveScheme', 'Leave Scheme'],
    ['dateOfJoining', 'Date of Joining'],
    ['empStatus', 'Emp Status'],
    ['dateOfBirth', 'Date of Birth'],
    ['mobile', 'Mobile Number 1'],
    ['structureCode', 'Compensation Structure'],
  ];
  mandatory.forEach(([k, label]) => {
    if (!safeString(rec[k]).trim()) errors.push(label + ' is required.');
  });

  const sc = safeString(rec.structureCode).toUpperCase();
  if (sc) {
    const known = (ctx.structures || []).find((s) => s.code === sc);
    const current = safeString(ctx.currentStructure).toUpperCase();
    if (!known) errors.push('Compensation Structure ' + sc + ' does not exist.');
    else if (!known.active && sc !== current) errors.push('Compensation Structure ' + sc + ' is inactive and cannot be newly assigned.');
  }

  function masterActive(kind, value) {
    const v = safeString(value);
    if (!v) return;
    const row = masters.find((m) => m.kind === kind && m.name === v);
    if (!row) errors.push(v + ' is not a ' + kind.toLowerCase().replace(/_/g, ' ') + ' in the masters.');
    else if (!row.active && v !== safeString(ctx.current && ctx.current[kind])) {
      errors.push(v + ' is inactive and cannot be chosen for a new record.');
    }
  }
  masterActive('DEPARTMENT', rec.department);
  masterActive('DESIGNATION', rec.designation);
  masterActive('WORK_LOCATION', rec.workLocation);
  masterActive('LEAVE_SCHEME', rec.leaveScheme);
  masterActive('EMP_STATUS', rec.empStatus);

  if (safeString(rec.mobile) && !looksLikeMobile(rec.mobile)) {
    warnings.push('Mobile Number 1 does not look like a 10-digit Indian mobile.');
  }
  if (safeString(rec.email) && !looksLikeEmail(rec.email)) errors.push('Email is not a valid address.');
  if (safeString(rec.pan) && !looksLikePan(rec.pan)) {
    errors.push('PAN must be 5 letters, 4 digits, 1 letter — for example ABCDE1234F.');
  }
  if (safeString(rec.aadhaar) && !looksLikeAadhaar(rec.aadhaar)) errors.push('Aadhaar must be 12 digits.');
  if (safeString(rec.ifsc) && !looksLikeIfsc(rec.ifsc)) {
    warnings.push('IFSC does not match the usual format (4 letters, 0, then 6 characters).');
  }

  const dob = safeString(rec.dateOfBirth) ? parseIso(rec.dateOfBirth) : null;
  const doj = safeString(rec.dateOfJoining) ? parseIso(rec.dateOfJoining) : null;
  const doc = safeString(rec.dateOfConfirmation) ? parseIso(rec.dateOfConfirmation) : null;
  const dol = safeString(rec.dateOfLeaving) ? parseIso(rec.dateOfLeaving) : null;
  if (safeString(rec.dateOfBirth) && !dob) errors.push('Date of Birth is not a valid date.');
  if (safeString(rec.dateOfJoining) && !doj) errors.push('Date of Joining is not a valid date.');
  if (safeString(rec.dateOfConfirmation) && !doc) errors.push('Date of Confirmation is not a valid date.');
  if (safeString(rec.dateOfLeaving) && !dol) errors.push('Date of Leaving is not a valid date.');
  if (dob && doj) {
    const age = yearsBetween(dob, doj);
    if (age < 18) errors.push('Employee would be under 18 on the date of joining.');
    if (age > 70) warnings.push('Employee would be over 70 on the date of joining. Check the dates.');
  }
  if (doc && doj && doc < doj) errors.push('Date of Confirmation cannot be before Date of Joining.');
  if (dol && doj && dol < doj) errors.push('Date of Leaving cannot be before Date of Joining.');

  const statusRow = masters.find((m) => m.kind === 'EMP_STATUS' && m.name === safeString(rec.empStatus));
  const exited = statusRow && String(statusRow.attribute).toUpperCase() === 'EXITED';
  if (exited && !safeString(rec.dateOfLeaving)) {
    errors.push('Status "' + rec.empStatus + '" means the employee has left. Date of Leaving is required.');
  }
  if (!exited && safeString(rec.dateOfLeaving)) {
    errors.push('Date of Leaving is filled but the status "' + rec.empStatus + '" is still active.');
  }
  if (exited && !safeString(rec.reasonForLeaving)) warnings.push('Reason for Leaving is blank.');

  const mgr = safeString(rec.reportingManager).toUpperCase();
  if (mgr) {
    if (existingId && mgr === existingId) errors.push('An employee cannot report to themselves.');
    const others = ctx.others || [];
    if (!others.some((o) => safeString(o.employeeId).toUpperCase() === mgr)) {
      errors.push('Reporting Manager ' + mgr + ' is not an existing employee.');
    }
  }

  const panIn = safeString(rec.pan).toUpperCase();
  const aadIn = safeString(rec.aadhaar).replace(/\D/g, '');
  (ctx.others || []).forEach((o) => {
    if (existingId && safeString(o.employeeId).toUpperCase() === existingId) return;
    if (panIn && safeString(o.pan).toUpperCase() === panIn) {
      errors.push('PAN ' + panIn + ' already belongs to ' + (o.name || o.employeeId) + ' (' + o.employeeId + ').');
    }
    if (aadIn && safeString(o.aadhaar).replace(/\D/g, '') === aadIn) {
      errors.push('Aadhaar already belongs to ' + (o.name || o.employeeId) + ' (' + o.employeeId + ').');
    }
  });

  if (rec.ctc !== undefined && rec.ctc !== '' && Number.isNaN(Number(rec.ctc))) {
    errors.push('CTC must be a number.');
  } else if (Number(rec.ctc) < 0) errors.push('CTC cannot be negative.');

  return { errors, warnings };
}

/**
 * Exact employee id wins (DEF-18). "DEMO-001" must not also return DEMO-010
 * or every id that merely starts with that text.
 */
export function filterEmployees(list, q) {
  const query = safeString(q).trim().toLowerCase();
  if (!query) return list.slice();
  const exact = list.filter((e) => safeString(e.employeeId || e.employee_id).toLowerCase() === query);
  if (exact.length) return exact;
  return list.filter((e) => {
    const blob = [
      e.employeeId, e.employee_id, e.name, e.department, e.designation, e.mobile, e.pan,
    ].map((x) => safeString(x).toLowerCase()).join(' ');
    return blob.includes(query);
  });
}

export function handbookHeads() {
  return [
    { code: 'E1', series: 'E', headType: 'Fixed', name: 'Basic Salary', active: true, onPayslip: true },
    { code: 'E2', series: 'E', headType: 'Fixed', name: 'House Rent Allowance', active: true, onPayslip: true },
    { code: 'E3', series: 'E', headType: 'Fixed', name: 'Performance Linked Incentive', active: true, onPayslip: true },
    { code: 'D1', series: 'D', headType: 'Fixed', name: 'PF Employee Share', active: true, onPayslip: true },
    { code: 'D2', series: 'D', headType: 'Fixed', name: 'ESIC Employee Share', active: true, onPayslip: true },
    { code: 'D3', series: 'D', headType: 'Fixed', name: 'Professional Tax', active: true, onPayslip: true },
    { code: 'C1', series: 'C', headType: 'Fixed', name: 'PF Employer Share', active: true, onPayslip: false },
    { code: 'C2', series: 'C', headType: 'Fixed', name: 'ESIC Employer Share', active: true, onPayslip: false },
  ];
}

/** Placeholder statutory rates from the handbook. The CA still has to confirm them. */
export function handbookStatutory() {
  return {
    CTC_INCLUDES_EMPLOYER_CONTRIB: 'Yes',
    ROUND_DECIMALS: 0,
    PF_APPLICABLE: 'Yes',
    ESIC_APPLICABLE: 'Yes',
    PT_APPLICABLE: 'No',
    PF_BASE_CODE: 'E1',
    PF_EMPLOYEE_RATE: 12,
    PF_EMPLOYER_RATE: 12,
    PF_BASIC_CEILING: 15000,
    PF_CEILING_PRORATE: 'No',
    PF_EMPLOYEE_CODE: 'D1',
    PF_EMPLOYER_CODE: 'C1',
    ESIC_EMPLOYEE_RATE: 0.75,
    ESIC_EMPLOYER_RATE: 3.25,
    ESIC_GROSS_LIMIT: 21000,
    ESIC_EMPLOYEE_CODE: 'D2',
    ESIC_EMPLOYER_CODE: 'C2',
    PT_CODE: 'D3',
    PT_BASE: 'GROSS',
    EPS_EMPLOYER_RATE: 8.33,
  };
}

export function stdStructureRows() {
  return [
    { code: 'E1', name: 'Basic Salary', basis: 'PCT_OF_GROSS', value: 50, series: 'E' },
    { code: 'E2', name: 'House Rent Allowance', basis: 'PCT_OF_BASIC', value: 40, series: 'E' },
    { code: 'E3', name: 'Performance Linked Incentive', basis: 'BALANCE', value: '', series: 'E' },
  ];
}

export function stdCfg(extraHeads) {
  const heads = handbookHeads().concat(extraHeads || []);
  const names = {};
  heads.forEach((h) => { names[h.code] = h.name; });
  return {
    structure: stdStructureRows(),
    statutory: handbookStatutory(),
    ptSlabs: [],
    headNames: names,
    heads,
  };
}

export function headMap(heads) {
  const m = {};
  (heads || []).forEach((h) => { m[h.code] = h; });
  return m;
}
