/**
 * Dream Payroll HTTP API. Payroll math lives in /engine and is only called in
 * small batches so a request stays inside the Workers free CPU budget.
 */
import {
  amountInWords, buildSlip, buildSyntheticEmployee, cleanExtras, computeEmployeeMonth,
  computeStructureCore, daysInMonth, denominatorFor, folderPathFor, masterOptions,
  mastersForNew, nextHeadCode, normName, num, parsePaste, payslipFileName, periodLabel,
  reserveAllowance, runId, sessionMinutes, shardOf, sumYtd, fyFor, priorRunIds,
  validateConfig, validateEmployee, validatePaste, validateStructureRows,
  MAX_ITEM_ATTEMPTS, attemptsExhausted, jobAccess, jobItemsAuth, planJobQueue, relaySecretAllowed,
  tokenExpiresAt, isD1WriteLimit, shouldWriteSetting,
} from '../../engine/index.js';
import { IMPORT_HEADERS, csvObjects, recordToEmployee } from '../../engine/csv.js';
import { payslipStatus, pumpRequest, retryEmail, retryGenerate, startEmail, startGenerate } from './pipeline.js';

const PBKDF2_ITERS = 10000;
const CHUNK = 20;
const PRODUCE = 'ENABLE PRODUCTION EMAIL';
const DISABLE = 'DISABLE PRODUCTION EMAIL';
const TEST_EMAIL_DEFAULT = 'office.corporatecentral@gmail.com';
const GH_REPO = 'officecorporatecentral-pixel/dream-payroll';

const isolate = { marker: '', salt: '', hash: '' };

function bad(status, message, extra) {
  const e = new Error(message);
  e.status = status;
  e.extra = extra;
  return e;
}
function json(data, status = 200, headers) {
  return Response.json(data, { status, headers });
}
function nowIso() { return new Date().toISOString(); }
function monthPad(month, year) {
  const m = String(month).padStart(2, '0');
  const last = String(daysInMonth(month, year)).padStart(2, '0');
  return { start: `${year}-${m}-01`, end: `${year}-${m}-${last}` };
}
function cookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function secureRequest(request) {
  const url = new URL(request.url);
  return url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
}
function sessionCookie(token, maxAge, secure) {
  const bits = [`dp_session=${token}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (secure) bits.push('Secure');
  return bits.join('; ');
}
async function readBody(request) {
  const text = await request.text();
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { throw bad(400, 'Invalid JSON'); }
}
function safeEqual(a, b) {
  const aa = String(a);
  const bb = String(b);
  let d = aa.length ^ bb.length;
  const n = Math.max(aa.length, bb.length);
  for (let i = 0; i < n; i++) d |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return d === 0;
}
function bytesToHex(bytes) {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(buf));
}
async function sessionHash(token, env) {
  if (!env.SESSION_SECRET) throw bad(503, 'SESSION_SECRET is not configured.');
  return sha256(token + '.' + env.SESSION_SECRET);
}
function randomToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}
async function pbkdf2Hex(password, saltHex) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: PBKDF2_ITERS },
    key, 256,
  );
  return bytesToHex(new Uint8Array(bits));
}
let jobSchemaReady = false;
async function ensureJobSchema(db) {
  if (jobSchemaReady) return;
  const info = await db.prepare('PRAGMA table_info(jobs)').all();
  const names = new Set((info.results || []).map((c) => c.name));
  if (!names.has('token_expires_at')) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN token_expires_at TEXT NOT NULL DEFAULT ''").run();
  }
  if (!names.has('finished_at')) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN finished_at TEXT NOT NULL DEFAULT ''").run();
  }
  if (!names.has('folder_id')) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN folder_id TEXT NOT NULL DEFAULT ''").run();
  }
  jobSchemaReady = true;
}

async function setting(db, key, dflt = '') {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : dflt;
}
async function putSetting(db, key, value) {
  const next = String(value);
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  if (!shouldWriteSetting(row ? row.value : null, next)) return;
  await db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE settings.value != excluded.value`)
    .bind(key, next).run();
}

async function rememberAdmin(env, salt, hash) {
  isolate.marker = await sha256(env.ADMIN_PASSWORD || '');
  isolate.salt = salt;
  isolate.hash = hash;
}

async function expectedAdminHash(env) {
  const marker = await sha256(env.ADMIN_PASSWORD || '');
  if (isolate.marker === marker && isolate.hash) return isolate;
  let salt = await setting(env.DB, 'admin_pw_salt', '');
  const stored = await setting(env.DB, 'admin_pw_hash', '');
  if (!salt) {
    salt = randomToken();
    try { await putSetting(env.DB, 'admin_pw_salt', salt); }
    catch (err) { if (!isD1WriteLimit(err)) throw err; }
  }
  const hash = await pbkdf2Hex(env.ADMIN_PASSWORD, salt);
  if (shouldWriteSetting(stored || null, hash)) {
    try { await putSetting(env.DB, 'admin_pw_hash', hash); }
    catch (err) { if (!isD1WriteLimit(err)) throw err; }
  }
  await rememberAdmin(env, salt, hash);
  return isolate;
}

async function login(request, env) {
  if (!env.ADMIN_PASSWORD) throw bad(503, 'ADMIN_PASSWORD is not configured.');
  const body = await readBody(request);
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  const guard = await env.DB.prepare('SELECT fails, locked_until FROM login_guard WHERE id = 1').first();
  if (guard && guard.locked_until && guard.locked_until > nowIso()) {
    return json({ ok: false, message: 'Sign-in failed. Try again in a few minutes.' }, 401);
  }
  const admin = await expectedAdminHash(env);
  const actual = await pbkdf2Hex(password, admin.salt);
  const ok = username === 'admin' && safeEqual(actual, admin.hash);
  if (!ok) {
    const fails = (guard ? Number(guard.fails) : 0) + 1;
    const locked = fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : '';
    try {
      await env.DB.prepare('UPDATE login_guard SET fails = ?, locked_until = ? WHERE id = 1 AND (fails != ? OR locked_until != ?)')
        .bind(locked ? 0 : fails, locked, locked ? 0 : fails, locked).run();
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
    return json({ ok: false, message: 'Sign-in failed.' }, 401);
  }
  try {
    await env.DB.prepare("UPDATE login_guard SET fails = 0, locked_until = '' WHERE id = 1 AND (fails != 0 OR locked_until != '')").run();
  } catch (err) {
    if (!isD1WriteLimit(err)) throw err;
  }
  const mins = sessionMinutes(await setting(env.DB, 'SESSION_TIMEOUT_MINUTES', '60'));
  const token = randomToken();
  const exp = new Date(Date.now() + mins * 60 * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)')
    .bind(await sessionHash(token, env), nowIso(), exp).run();
  const stale = await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires_at < ?').bind(nowIso()).first();
  if (Number(stale?.n) > 0) {
    try {
      await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowIso()).run();
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
  }
  return json({ ok: true, username: 'admin', minutes: mins }, 200, {
    'set-cookie': sessionCookie(token, mins * 60, secureRequest(request)),
  });
}

async function logout(request, env) {
  const token = cookies(request).dp_session || '';
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sessionHash(token, env)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0, secureRequest(request)) });
}

async function sessionPresent(request, env) {
  try {
    await requireSession(request, env);
    return true;
  } catch (err) {
    if (err.status === 401) return false;
    throw err;
  }
}

async function requireSession(request, env) {
  const token = cookies(request).dp_session || '';
  if (!token) throw bad(401, 'Your session has ended. Sign in again.', { code: 'SESSION_EXPIRED' });
  const row = await env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(await sessionHash(token, env)).first();
  if (!row || row.expires_at < nowIso()) {
    throw bad(401, 'Your session has ended. Sign in again.', { code: 'SESSION_EXPIRED' });
  }
  return true;
}

function mapEmp(row) {
  if (!row) return null;
  return {
    employeeId: row.employee_id,
    name: row.name,
    designation: row.designation,
    department: row.department,
    workLocation: row.work_location,
    leaveScheme: row.leave_scheme,
    empStatus: row.emp_status,
    exited: String(row.attribute || '') === 'EXITED',
    dateOfJoining: row.date_of_joining,
    dateOfBirth: row.date_of_birth,
    dateOfConfirmation: row.date_of_confirmation || '',
    dateOfLeaving: row.date_of_leaving,
    reasonForLeaving: row.reason_for_leaving || '',
    mobile: row.mobile,
    email: row.email,
    pan: row.pan,
    aadhaar: row.aadhaar,
    gender: row.gender || '',
    ctc: row.ctc,
    pfEligible: !!row.pf_eligible,
    esicEligible: !!row.esic_eligible,
    structureCode: row.structure_code,
    uan: row.uan || '',
    esicIp: row.esic_ip || '',
    bankName: row.bank_name || '',
    accountNo: row.account_no || '',
    ifsc: row.ifsc || '',
    reportingManager: row.reporting_manager || '',
  };
}

const EMP_INSERT = `INSERT INTO employees (
  employee_id, name, designation, department, work_location, leave_scheme, emp_status,
  date_of_joining, date_of_birth, date_of_confirmation, date_of_leaving, reason_for_leaving,
  mobile, email, pan, aadhaar, gender, ctc, pf_eligible, esic_eligible, structure_code,
  uan, esic_ip, bank_name, account_no, ifsc, reporting_manager, created_at, updated_at
) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

function empBinds(id, e, ts, created) {
  return [
    id, e.name.trim(), e.designation, e.department, e.workLocation, e.leaveScheme, e.empStatus,
    e.dateOfJoining, e.dateOfBirth, e.dateOfConfirmation || '', e.dateOfLeaving || '', e.reasonForLeaving || '',
    e.mobile, e.email || '', (e.pan || '').toUpperCase(), e.aadhaar || '', e.gender || '',
    num(e.ctc), e.pfEligible ? 1 : 0, e.esicEligible ? 1 : 0, (e.structureCode || 'STD').toUpperCase(),
    e.uan || '', e.esicIp || '', e.bankName || '', e.accountNo || '', (e.ifsc || '').toUpperCase(),
    (e.reportingManager || '').toUpperCase(), created || ts, ts,
  ];
}

async function loadMasters(db) {
  const rows = await db.prepare('SELECT kind, name, attribute, active FROM masters ORDER BY kind, name').all();
  return rows.results.map((r) => ({ kind: r.kind, name: r.name, attribute: r.attribute, active: !!r.active }));
}
async function loadStructures(db) {
  const rows = await db.prepare('SELECT code, name, active FROM structures').all();
  return rows.results.map((r) => ({ code: r.code, name: r.name, active: !!r.active }));
}

async function validateForSave(db, emp, existingId) {
  const masters = await loadMasters(db);
  const structures = await loadStructures(db);
  const others = [];
  const pan = String(emp.pan || '').toUpperCase();
  const aadhaar = String(emp.aadhaar || '').replace(/\D/g, '');
  if (pan) {
    const hit = await db.prepare('SELECT employee_id, name, pan, aadhaar FROM employees WHERE pan = ? AND employee_id != ?')
      .bind(pan, existingId || '').all();
    others.push(...hit.results.map((r) => ({ employeeId: r.employee_id, name: r.name, pan: r.pan, aadhaar: r.aadhaar })));
  }
  if (aadhaar) {
    const hit = await db.prepare('SELECT employee_id, name, pan, aadhaar FROM employees WHERE aadhaar = ? AND employee_id != ?')
      .bind(aadhaar, existingId || '').all();
    others.push(...hit.results.map((r) => ({ employeeId: r.employee_id, name: r.name, pan: r.pan, aadhaar: r.aadhaar })));
  }
  const mgr = String(emp.reportingManager || '').toUpperCase();
  if (mgr) {
    const m = await db.prepare('SELECT employee_id FROM employees WHERE employee_id = ?').bind(mgr).first();
    if (m) others.push({ employeeId: m.employee_id, pan: '', aadhaar: '' });
  }
  let currentStructure = '';
  const current = {};
  if (existingId) {
    const prev = await db.prepare('SELECT structure_code, department, designation, work_location, leave_scheme, emp_status FROM employees WHERE employee_id = ?')
      .bind(existingId).first();
    if (prev) {
      currentStructure = prev.structure_code;
      current.DEPARTMENT = prev.department;
      current.DESIGNATION = prev.designation;
      current.WORK_LOCATION = prev.work_location;
      current.LEAVE_SCHEME = prev.leave_scheme;
      current.EMP_STATUS = prev.emp_status;
    }
  }
  return validateEmployee({ ...emp, employeeId: existingId || '' }, {
    masters, structures, others, existingId, currentStructure, current,
  });
}

async function allocateIds(db, n) {
  const row = await db.prepare(
    `UPDATE settings SET value = CAST(CAST(value AS INTEGER) + ? AS TEXT) WHERE key = 'EMP_ID_LAST_NUMBER' RETURNING value`,
  ).bind(n).first();
  const last = Number(row.value);
  const prefix = await setting(db, 'EMP_ID_PREFIX', 'DRM');
  const width = Number(await setting(db, 'EMP_ID_PAD_WIDTH', '3')) || 3;
  const ids = [];
  for (let i = last - n + 1; i <= last; i++) ids.push(prefix + '-' + String(i).padStart(width, '0'));
  return ids;
}

async function loadBundle(db) {
  const [headsR, structR, rowsR, statR, slabR, defR] = await db.batch([
    db.prepare('SELECT code, series, head_type AS headType, name, description, on_payslip AS onPayslip, active, sort_order AS sortOrder FROM pay_heads ORDER BY sort_order, code'),
    db.prepare('SELECT code, name, description, active, is_default AS isDefault FROM structures ORDER BY code'),
    db.prepare('SELECT structure_code AS structureCode, code, basis, value, notes, sort_order AS sortOrder FROM structure_rows ORDER BY sort_order, code'),
    db.prepare('SELECT key, value FROM statutory'),
    db.prepare('SELECT wage_from AS "from", wage_to AS "to", amount FROM pt_slabs ORDER BY sort_order, wage_from'),
    db.prepare("SELECT value FROM settings WHERE key = 'PAY_DEFAULT_STRUCTURE'"),
  ]);
  const heads = headsR.results.map((h) => ({
    code: h.code, series: h.series, headType: h.headType, name: h.name, description: h.description || '',
    onPayslip: !!h.onPayslip, active: !!h.active, sortOrder: h.sortOrder,
  }));
  const byCode = {};
  const headNames = {};
  heads.forEach((h) => { byCode[h.code] = h; headNames[h.code] = h.name; });
  const byStructure = {};
  rowsR.results.forEach((r) => {
    const head = byCode[r.code] || {};
    (byStructure[r.structureCode] = byStructure[r.structureCode] || []).push({
      code: r.code, name: head.name || r.code, basis: String(r.basis || '').toUpperCase(),
      value: String(r.basis || '').toUpperCase() === 'BALANCE' ? '' : r.value,
      series: head.series || 'E', notes: r.notes || '',
    });
  });
  const statutory = {};
  statR.results.forEach((r) => { statutory[r.key] = r.value; });
  const ptSlabs = slabR.results.map((s) => ({ from: s.from, to: s.to, amount: s.amount }));
  return {
    heads, byCode, headNames, byStructure, statutory, ptSlabs,
    structures: structR.results.map((s) => ({
      code: s.code, name: s.name, description: s.description || '', active: !!s.active, isDefault: !!s.isDefault,
    })),
    defaultStructure: (defR.results[0] && defR.results[0].value) || 'STD',
  };
}

function bundleForValidate(bundle) {
  return {
    heads: bundle.heads,
    structures: bundle.byStructure,
    statutory: bundle.statutory,
    ptSlabs: bundle.ptSlabs,
    defaultStructure: bundle.defaultStructure,
  };
}
function cfgFor(bundle, code) {
  const c = String(code || bundle.defaultStructure || 'STD').toUpperCase();
  const rows = bundle.byStructure[c];
  if (!rows || !rows.length) return { cfg: null, code: c, error: 'Compensation structure "' + c + '" has no rows.' };
  return {
    code: c, error: '',
    cfg: { structure: rows, statutory: bundle.statutory, ptSlabs: bundle.ptSlabs, headNames: bundle.headNames, heads: bundle.heads },
  };
}

async function companyRow(db) {
  const c = await db.prepare('SELECT * FROM company WHERE id = 1').first();
  return {
    name: c?.name || '', address: c?.address || '', phone: c?.phone || '', email: c?.email || '',
    pan: c?.pan || '', tan: c?.tan || '', gstin: c?.gstin || '', pfCode: c?.pf_code || '', esicCode: c?.esic_code || '',
  };
}

const ELIGIBLE = `
  COALESCE(m.attribute, '') != 'EXITED'
  AND e.date_of_joining != ''
  AND e.date_of_joining <= ?
  AND (e.date_of_leaving = '' OR e.date_of_leaving >= ?)
`;

async function summary(db, runId) {
  const row = await db.prepare(`
    SELECT COUNT(*) AS n,
      COALESCE(SUM(gross), 0) AS gross,
      COALESCE(SUM(deductions), 0) AS deductions,
      COALESCE(SUM(net_payable), 0) AS net_payable,
      COALESCE(SUM(hold), 0) AS hold,
      COALESCE(SUM(employer_cost), 0) AS employer_cost,
      COALESCE(SUM(CASE WHEN errors != '' THEN 1 ELSE 0 END), 0) AS errors
    FROM run_lines WHERE run_id = ?
  `).bind(runId).first();
  return {
    employees: Number(row.n) || 0,
    gross: Number(row.gross) || 0,
    deductions: Number(row.deductions) || 0,
    netPayable: Number(row.net_payable) || 0,
    hold: Number(row.hold) || 0,
    employerCost: Number(row.employer_cost) || 0,
    errors: Number(row.errors) || 0,
  };
}

async function getRun(db, runId) {
  return db.prepare('SELECT * FROM runs WHERE run_id = ?').bind(runId).first();
}

function tag(lines, byCode, series) {
  return (lines || []).map((l) => {
    const h = byCode[l.code] || {};
    return {
      ...l,
      series: l.benefit ? 'C' : (h.series || series),
      onPayslip: h.onPayslip !== undefined && h.code ? !!h.onPayslip : series !== 'C',
    };
  });
}

async function persistLine(db, run, row, result, structureCode) {
  const snap = {
    earnings: tag(result.earnings, {}, 'E').map((e) => ({ ...e, series: (run.byCode[e.code] || {}).series || (e.misc ? 'E' : 'E') })),
    deductions: result.deductions,
    employer: result.employerContrib,
    totals: result.totals,
    warnings: result.warnings,
    errors: result.errors,
  };
  // series tags using the bundle passed on run.byCode
  snap.earnings = tag(result.earnings, run.byCode, 'E');
  snap.deductions = tag(result.deductions, run.byCode, 'D');
  snap.employer = tag(result.employerContrib, run.byCode, 'C');
  const errors = (result.errors || []).join('; ');
  const warnings = (result.warnings || []).join('; ');
  const totals = result.totals || {};
  const stmts = [
    db.prepare(`INSERT INTO run_lines (
      run_id, employee_id, name, emp_status, ctc, pf_eligible, esic_eligible, structure_code,
      payable_days, hold, gross, deductions, net_pay, net_payable, employer_cost,
      line_status, warnings, errors, snapshot,
      doj, designation, department, location, pan, uan, esic_ip, bank_name, account_no, email
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(run_id, employee_id) DO UPDATE SET
      name=excluded.name, emp_status=excluded.emp_status, ctc=excluded.ctc,
      pf_eligible=excluded.pf_eligible, esic_eligible=excluded.esic_eligible, structure_code=excluded.structure_code,
      payable_days=excluded.payable_days, hold=excluded.hold, gross=excluded.gross, deductions=excluded.deductions,
      net_pay=excluded.net_pay, net_payable=excluded.net_payable, employer_cost=excluded.employer_cost,
      line_status=excluded.line_status, warnings=excluded.warnings, errors=excluded.errors, snapshot=excluded.snapshot,
      doj=excluded.doj, designation=excluded.designation, department=excluded.department, location=excluded.location,
      pan=excluded.pan, uan=excluded.uan, esic_ip=excluded.esic_ip, bank_name=excluded.bank_name,
      account_no=excluded.account_no, email=excluded.email`).bind(
      run.run_id, row.employee_id, row.name, row.emp_status, row.ctc, row.pf_eligible ? 1 : 0, row.esic_eligible ? 1 : 0,
      structureCode, totals.payableDays || 0, totals.hold || 0, totals.grossEarnings || 0, totals.totalDeductions || 0,
      totals.netPay || 0, totals.netPayable || 0, totals.employerCost || 0,
      errors ? 'Error' : 'Draft', warnings, errors, JSON.stringify(snap),
      row.date_of_joining || '', row.designation || '', row.department || '', row.work_location || '',
      row.pan || '', row.uan || '', row.esic_ip || '', row.bank_name || '', row.account_no || '', row.email || '',
    ),
    db.prepare('DELETE FROM register WHERE run_id = ? AND employee_id = ?').bind(run.run_id, row.employee_id),
  ];
  const reg = []
    .concat(snap.earnings.map((l) => ({ ...l, series: 'E' })))
    .concat(snap.deductions.map((l) => ({ ...l, series: l.series || 'D' })))
    .concat(snap.employer.map((l) => ({ ...l, series: 'C' })));
  // Keep the series tag already applied.
  const lines = [...snap.earnings, ...snap.deductions, ...snap.employer];
  for (const l of lines) {
    if (!l.code) continue;
    stmts.push(db.prepare(
      'INSERT INTO register (run_id, employee_id, code, name, series, amount) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(run.run_id, row.employee_id, l.code, l.name || l.code, l.series || 'E', num(l.amount)));
  }
  void reg;
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
}

async function extrasFor(db, runId, ids) {
  const map = {};
  if (!ids.length) return map;
  const ph = ids.map(() => '?').join(',');
  const rows = await db.prepare(
    `SELECT employee_id, code, amount FROM run_extras WHERE run_id = ? AND employee_id IN (${ph})`,
  ).bind(runId, ...ids).all();
  rows.results.forEach((r) => {
    (map[r.employee_id] = map[r.employee_id] || []).push({ code: r.code, amount: r.amount });
  });
  return map;
}

async function computeRows(db, run, bundle, rows) {
  const ids = rows.map((r) => r.employee_id);
  const extras = await extrasFor(db, run.run_id, ids);
  for (const row of rows) {
    const sc = cfgFor(bundle, row.structure_code);
    let result;
    if (!sc.cfg) {
      result = {
        earnings: [], deductions: [], employerContrib: [],
        totals: { payableDays: 0, totalDays: run.total_days, grossEarnings: 0, totalDeductions: 0, hold: 0, netPay: 0, netPayable: 0, employerCost: 0 },
        errors: [sc.error], warnings: [],
      };
    } else {
      result = computeEmployeeMonth({
        employee: {
          ctc: row.ctc, pfEligible: !!row.pf_eligible, esicEligible: !!row.esic_eligible,
          dateOfJoining: row.date_of_joining, dateOfLeaving: row.date_of_leaving,
          structureCode: sc.code,
        },
        cfg: sc.cfg,
        payableDays: row.payable_days === undefined || row.payable_days === null ? run.total_days : row.payable_days,
        totalDays: run.total_days,
        hold: row.hold || 0,
        extras: extras[row.employee_id] || [],
        year: run.year, month: run.month,
        exited: String(row.attribute || '') === 'EXITED',
      });
    }
    await persistLine(db, { ...run, byCode: bundle.byCode }, row, result, sc.code);
  }
}

export async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === 'GET' && path === '/api/health') return json({ ok: true, service: 'dream-payroll' });
  if (method === 'POST' && path === '/api/login') return login(request, env);
  if (method === 'POST' && path === '/api/logout') return logout(request, env);

  const itemsGet = path.match(/^\/api\/jobs\/([^/]+)\/items$/);
  if (itemsGet && method === 'GET') {
    const id = decodeURIComponent(itemsGet[1]);
    const hasSession = await sessionPresent(request, env);
    let jobTokenActive = false;
    if (!hasSession) {
      try {
        await requireJob(request, env, id);
        jobTokenActive = true;
      } catch (err) {
        if (err.status !== 401) throw err;
      }
    }
    const auth = jobItemsAuth({ hasSession, jobTokenActive });
    if (!auth.ok) throw bad(auth.status, auth.message);
    return jobItemsPage(env.DB, id, url);
  }

  if (method === 'POST' && path === '/api/internal/pump') return pumpRequest(request, env, ctx);

  const jobMatch = path.match(/^\/api\/jobs\/([^/]+)\/(shard|items|reserve-emails|release-emails|relay|metrics|logs|finish)$/);
  if (jobMatch && !(jobMatch[2] === 'items' && method === 'GET')) {
    return jobRoute(request, env, decodeURIComponent(jobMatch[1]), jobMatch[2]);
  }

  await requireSession(request, env);
  const db = env.DB;

  if (method === 'GET' && path === '/api/me') {
    const company = await companyRow(db);
    const mode = (await setting(db, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
    const cap = Number(await setting(db, 'TEST_EMAIL_CAP', '100')) || 100;
    const sent = Number((await db.prepare('SELECT test_sent FROM email_counter WHERE id = 1').first()).test_sent) || 0;
    return json({
      ok: true, username: 'admin', company: company.name, emailMode: mode,
      testEmailCap: cap, testEmailsSent: sent,
      sessionMinutes: sessionMinutes(await setting(db, 'SESSION_TIMEOUT_MINUTES', '60')),
    });
  }

  if (path === '/api/company' && method === 'GET') return json({ ok: true, company: await companyRow(db) });
  if (path === '/api/company' && method === 'PUT') return saveCompany(db, await readBody(request));

  if (path === '/api/masters' && method === 'GET') {
    const masters = await loadMasters(db);
    const kind = url.searchParams.get('kind') || '';
    const current = url.searchParams.get('current') || '';
    const rows = kind ? masterOptions(masters, kind, current) : masters;
    return json({ ok: true, masters: rows });
  }
  if (path === '/api/masters' && method === 'POST') return addMaster(db, await readBody(request));
  if (path === '/api/masters/active' && method === 'POST') return setMasterActive(db, await readBody(request));

  if (path === '/api/heads' && method === 'GET') {
    const bundle = await loadBundle(db);
    return json({ ok: true, heads: bundle.heads });
  }
  if (path === '/api/heads' && method === 'POST') return createHead(db, await readBody(request));
  if (path === '/api/heads/active' && method === 'POST') return setHeadActive(db, await readBody(request));

  if (path === '/api/structures' && method === 'GET') return json({ ok: true, ...(await structuresView(db)) });
  if (path === '/api/structures' && method === 'POST') return saveStructure(db, await readBody(request));
  if (path === '/api/structures/preview' && method === 'POST') return previewStructure(db, await readBody(request));

  if (path === '/api/statutory' && method === 'GET') {
    const bundle = await loadBundle(db);
    const v = validateConfig(bundleForValidate(bundle));
    return json({ ok: true, statutory: bundle.statutory, validation: v });
  }
  if (path === '/api/statutory' && method === 'PUT') return saveStatutory(db, await readBody(request));

  if (path === '/api/employees/template.csv' && method === 'GET') {
    return new Response(IMPORT_HEADERS.join(',') + '\n', {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="employees-template.csv"' },
    });
  }
  if (path === '/api/employees/meta' && method === 'GET') return employeeMeta(db, url);
  if (path === '/api/employees/import/preview' && method === 'POST') return importPreview(db, await readBody(request));
  if (path === '/api/employees/import' && method === 'POST') return importApply(db, await readBody(request));
  if (path === '/api/employees/synthetic' && method === 'POST') return synthetic(db, await readBody(request));
  if (path === '/api/employees' && method === 'GET') return listEmployees(db, url);
  if (path === '/api/employees' && method === 'POST') return createEmployee(db, await readBody(request));

  const empOne = path.match(/^\/api\/employees\/([^/]+)$/);
  if (empOne && method === 'GET') return getEmployee(db, decodeURIComponent(empOne[1]));
  if (empOne && method === 'PUT') return updateEmployee(db, decodeURIComponent(empOne[1]), await readBody(request));

  if (path === '/api/runs' && method === 'GET') return listRuns(db);
  if (path === '/api/runs' && method === 'POST') return openRun(db, await readBody(request));

  const runCompute = path.match(/^\/api\/runs\/([^/]+)\/compute$/);
  if (runCompute && method === 'POST') return computeChunk(db, decodeURIComponent(runCompute[1]), await readBody(request));
  const runLines = path.match(/^\/api\/runs\/([^/]+)\/lines$/);
  if (runLines && method === 'PUT') return saveLines(db, decodeURIComponent(runLines[1]), await readBody(request));
  const runFinal = path.match(/^\/api\/runs\/([^/]+)\/finalize$/);
  if (runFinal && method === 'POST') return finalizeRun(db, decodeURIComponent(runFinal[1]));
  const runReopen = path.match(/^\/api\/runs\/([^/]+)\/reopen$/);
  if (runReopen && method === 'POST') return reopenRun(db, decodeURIComponent(runReopen[1]), await readBody(request));
  const runSlip = path.match(/^\/api\/runs\/([^/]+)\/slip\/([^/]+)$/);
  if (runSlip && method === 'GET') return slip(db, decodeURIComponent(runSlip[1]), decodeURIComponent(runSlip[2]));
  const runPaste = path.match(/^\/api\/runs\/([^/]+)\/paste\/(preview|apply)$/);
  if (runPaste && method === 'POST') {
    return paste(db, decodeURIComponent(runPaste[1]), runPaste[2], await readBody(request));
  }
  const runPayslips = path.match(/^\/api\/runs\/([^/]+)\/payslips$/);
  if (runPayslips && method === 'GET') return json({ ok: true, ...(await payslipStatus(db, decodeURIComponent(runPayslips[1]))) });
  if (runPayslips && method === 'POST') return json(await startGenerate(env, ctx, request, decodeURIComponent(runPayslips[1])));
  const runPayslipRetry = path.match(/^\/api\/runs\/([^/]+)\/payslips\/retry$/);
  if (runPayslipRetry && method === 'POST') return json(await retryGenerate(env, ctx, request, decodeURIComponent(runPayslipRetry[1])));
  const runEmails = path.match(/^\/api\/runs\/([^/]+)\/emails$/);
  if (runEmails && method === 'POST') return json(await startEmail(env, ctx, request, decodeURIComponent(runEmails[1])));
  const runEmailRetry = path.match(/^\/api\/runs\/([^/]+)\/emails\/retry$/);
  if (runEmailRetry && method === 'POST') return json(await retryEmail(env, ctx, request, decodeURIComponent(runEmailRetry[1])));
  const runJob = path.match(/^\/api\/runs\/([^/]+)\/jobs$/);
  if (runJob && method === 'POST') return createJob(request, env, decodeURIComponent(runJob[1]), await readBody(request));
  const runOne = path.match(/^\/api\/runs\/([^/]+)$/);
  if (runOne && method === 'GET') return runDetail(db, decodeURIComponent(runOne[1]), url);

  const jobOne = path.match(/^\/api\/jobs\/([^/]+)$/);
  if (jobOne && method === 'GET') return jobProgress(db, decodeURIComponent(jobOne[1]));
  const jobItems = path.match(/^\/api\/jobs\/([^/]+)\/items$/);
  if (jobItems && method === 'GET') return jobItemsPage(db, decodeURIComponent(jobItems[1]), url);
  const jobCsv = path.match(/^\/api\/jobs\/([^/]+)\/export\.csv$/);
  if (jobCsv && method === 'GET') return jobCsvExport(db, decodeURIComponent(jobCsv[1]));
  const jobRetry = path.match(/^\/api\/jobs\/([^/]+)\/retry$/);
  if (jobRetry && method === 'POST') return retryJob(request, env, decodeURIComponent(jobRetry[1]));

  if (path === '/api/settings/email' && method === 'GET') return emailSettings(env);
  if (path === '/api/settings/email' && method === 'PUT') return saveEmailSettings(db, await readBody(request));
  if (path === '/api/settings/session' && method === 'PUT') {
    const b = await readBody(request);
    const mins = sessionMinutes(b.minutes);
    await putSetting(db, 'SESSION_TIMEOUT_MINUTES', mins);
    return json({ ok: true, minutes: mins });
  }

  return json({ ok: false, message: 'Not found' }, 404);
}

async function saveCompany(db, b) {
  const errors = [];
  const name = String(b.name || '').trim();
  const address = String(b.address || '').trim();
  if (!name) errors.push('Company name is required.');
  if (!address) errors.push('Address is required.');
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) errors.push('Email is not a valid address.');
  if (b.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(b.pan).toUpperCase())) errors.push('PAN must look like ABCDE1234F.');
  if (b.tan && !/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(String(b.tan).toUpperCase())) errors.push('TAN must look like ABCD12345E.');
  if (errors.length) return json({ ok: false, message: errors[0], errors }, 400);
  await db.prepare(`UPDATE company SET name=?, address=?, phone=?, email=?, pan=?, tan=?, gstin=?, pf_code=?, esic_code=? WHERE id=1`).bind(
    name, address, String(b.phone || ''), String(b.email || ''), String(b.pan || '').toUpperCase(),
    String(b.tan || '').toUpperCase(), String(b.gstin || '').toUpperCase(), String(b.pfCode || ''), String(b.esicCode || ''),
  ).run();
  return json({ ok: true, message: 'Company details saved.', company: await companyRow(db) });
}

async function addMaster(db, b) {
  const kind = String(b.kind || '').toUpperCase();
  const name = String(b.name || '').replace(/\s+/g, ' ').trim();
  if (!kind || !name) return json({ ok: false, message: 'Kind and name are required.' }, 400);
  const attribute = kind === 'EMP_STATUS' ? (String(b.attribute || 'ACTIVE').toUpperCase() === 'EXITED' ? 'EXITED' : 'ACTIVE') : '';
  try {
    await db.prepare('INSERT INTO masters (kind, name, attribute, active) VALUES (?, ?, ?, 1)').bind(kind, name, attribute).run();
  } catch (err) {
    return json({ ok: false, message: name + ' already exists.' }, 400);
  }
  return json({ ok: true, message: 'Added ' + name + '.' });
}
async function setMasterActive(db, b) {
  const active = b.active ? 1 : 0;
  const res = await db.prepare('UPDATE masters SET active = ? WHERE kind = ? AND name = ?')
    .bind(active, String(b.kind || ''), String(b.name || '')).run();
  if (!res.meta?.changes) return json({ ok: false, message: 'Master not found.' }, 404);
  return json({ ok: true, active: !!active });
}

async function createHead(db, b) {
  const bundle = await loadBundle(db);
  const series = String(b.series || '').toUpperCase();
  const name = String(b.name || '').replace(/\s+/g, ' ').trim();
  const headType = b.headType === 'Miscellaneous' ? 'Miscellaneous' : 'Fixed';
  if (!['E', 'D', 'C'].includes(series)) return json({ ok: false, message: 'Series must be E, D or C.' }, 400);
  if (!name) return json({ ok: false, message: 'Name is required.' }, 400);
  const norm = normName(name);
  if (bundle.heads.some((h) => normName(h.name) === norm)) {
    return json({ ok: false, message: 'A pay head with that name already exists.' }, 400);
  }
  const warnings = [];
  bundle.heads.forEach((h) => {
    const n = normName(h.name);
    if (n && (n.includes(norm) || norm.includes(n))) warnings.push('Similar to ' + h.code + ' ' + h.name + '.');
  });
  const code = nextHeadCode(series, bundle.heads.map((h) => h.code));
  const onPayslip = series === 'C' ? (b.onPayslip ? 1 : 0) : (b.onPayslip === false ? 0 : 1);
  await db.prepare(
    'INSERT INTO pay_heads (code, series, head_type, name, description, on_payslip, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
  ).bind(code, series, headType, name, String(b.description || '').slice(0, 200), onPayslip, bundle.heads.length + 1).run();
  return json({ ok: true, code, warnings, message: 'Created ' + code + ' ' + name + '.' });
}
async function setHeadActive(db, b) {
  await db.prepare('UPDATE pay_heads SET active = ? WHERE code = ?').bind(b.active ? 1 : 0, String(b.code || '').toUpperCase()).run();
  return json({ ok: true });
}

async function structuresView(db) {
  const bundle = await loadBundle(db);
  const counts = await db.prepare(`SELECT structure_code AS code, COUNT(*) AS n FROM employees GROUP BY structure_code`).all();
  const use = {};
  counts.results.forEach((r) => { use[r.code] = r.n; });
  return {
    structures: bundle.structures.map((s) => ({
      ...s,
      employees: use[s.code] || 0,
      rows: bundle.byStructure[s.code] || [],
    })),
    heads: bundle.heads.filter((h) => h.series === 'E' || (h.series === 'C' && h.code !== bundle.statutory.PF_EMPLOYER_CODE && h.code !== bundle.statutory.ESIC_EMPLOYER_CODE)),
    defaultCode: bundle.defaultStructure,
  };
}
async function saveStructure(db, b) {
  const bundle = await loadBundle(db);
  const headByCode = bundle.byCode;
  let code = String(b.code || '').toUpperCase();
  const name = String(b.name || '').replace(/\s+/g, ' ').trim();
  const errors = [];
  if (!name) errors.push('Give the structure a name.');
  const dup = bundle.structures.find((s) => s.code !== code && normName(s.name) === normName(name));
  if (dup) errors.push('A structure called "' + dup.name + '" already exists (' + dup.code + ').');
  const rows = (b.rows || []).filter((r) => r.code).map((r) => ({
    code: String(r.code).toUpperCase(),
    basis: String(r.basis || '').toUpperCase(),
    value: String(r.basis || '').toUpperCase() === 'BALANCE' ? '' : r.value,
    notes: String(r.notes || '').slice(0, 200),
    name: (headByCode[String(r.code).toUpperCase()] || {}).name || r.code,
  }));
  const v = validateStructureRows(rows, headByCode, bundle.statutory);
  v.errors.forEach((m) => errors.push('This structure ' + m));
  const active = b.active !== false;
  if (code === bundle.defaultStructure && !active) errors.push('The default structure cannot be deactivated.');
  if (!code) {
    let n = 0;
    bundle.structures.forEach((s) => { const m = /^CS(\d+)$/.exec(s.code); if (m) n = Math.max(n, Number(m[1])); });
    code = 'CS' + String(n + 1).padStart(2, '0');
  } else if (!bundle.structures.some((s) => s.code === code)) errors.push('Structure ' + code + ' not found.');
  if (errors.length) return json({ ok: false, message: errors[0], errors, warnings: v.warnings }, 400);
  const ts = nowIso();
  await db.batch([
    db.prepare(`INSERT INTO structures (code, name, description, active, is_default) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET name=excluded.name, description=excluded.description, active=excluded.active`)
      .bind(code, name, String(b.description || '').slice(0, 200), active ? 1 : 0, code === bundle.defaultStructure ? 1 : 0),
    db.prepare('DELETE FROM structure_rows WHERE structure_code = ?').bind(code),
  ]);
  const inserts = rows.map((r, i) => db.prepare(
    'INSERT INTO structure_rows (structure_code, code, basis, value, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(code, r.code, r.basis, r.value === '' ? '' : String(r.value), r.notes, i + 1));
  if (inserts.length) await db.batch(inserts);
  void ts;
  return json({ ok: true, code, warnings: v.warnings, message: 'Saved ' + name + ' (' + code + ').' });
}
async function previewStructure(db, b) {
  const bundle = await loadBundle(db);
  const rows = (b.rows || []).filter((r) => r.code).map((r) => {
    const code = String(r.code).toUpperCase();
    const head = bundle.byCode[code] || {};
    return {
      code, name: head.name || code, basis: String(r.basis || '').toUpperCase(),
      value: String(r.basis || '').toUpperCase() === 'BALANCE' ? '' : r.value,
      series: head.series || 'E',
    };
  });
  const v = validateStructureRows(rows, bundle.byCode, bundle.statutory);
  if (v.errors.length) return json({ ok: false, errors: v.errors }, 400);
  const cfg = { structure: rows, statutory: bundle.statutory, ptSlabs: bundle.ptSlabs, headNames: bundle.headNames, heads: bundle.heads };
  const r = computeStructureCore({ ctc: num(b.ctc), pfEligible: !!b.pfEligible, esicEligible: !!b.esicEligible }, cfg);
  return json({
    ok: !r.errors.length, errors: r.errors, warnings: r.warnings,
    earnings: r.earnings, deductions: r.deductions, employer: r.employerContrib, totals: r.totals,
  });
}
async function saveStatutory(db, b) {
  const values = b.values || b;
  const keys = Object.keys(values);
  const numeric = ['PF_EMPLOYEE_RATE', 'PF_EMPLOYER_RATE', 'PF_BASIC_CEILING', 'ESIC_EMPLOYEE_RATE', 'ESIC_EMPLOYER_RATE', 'ESIC_GROSS_LIMIT', 'ROUND_DECIMALS', 'EPS_EMPLOYER_RATE'];
  for (const k of keys) {
    if (numeric.includes(k) && values[k] !== '' && Number.isNaN(Number(values[k]))) {
      return json({ ok: false, message: k + ' must be a number (12, not "12%").' }, 400);
    }
  }
  const stmts = keys.map((k) => db.prepare(
    'INSERT INTO statutory (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).bind(k, String(values[k])));
  if (stmts.length) await db.batch(stmts);
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  return json({ ok: v.ok, message: v.ok ? 'Statutory settings saved.' : 'Saved, but payroll setup needs fixing.', validation: v });
}

async function employeeMeta(db, url) {
  const masters = await loadMasters(db);
  const structures = await loadStructures(db);
  const current = {
    DEPARTMENT: url.searchParams.get('department') || '',
    DESIGNATION: url.searchParams.get('designation') || '',
    WORK_LOCATION: url.searchParams.get('location') || '',
    LEAVE_SCHEME: url.searchParams.get('leave') || '',
    EMP_STATUS: url.searchParams.get('status') || '',
  };
  const kinds = ['DEPARTMENT', 'DESIGNATION', 'WORK_LOCATION', 'LEAVE_SCHEME', 'EMP_STATUS', 'GENDER'];
  const options = {};
  kinds.forEach((k) => { options[k] = masterOptions(masters, k, current[k] || ''); });
  const curStruct = (url.searchParams.get('structure') || '').toUpperCase();
  return json({
    ok: true,
    options,
    forNew: {
      DEPARTMENT: mastersForNew(masters, 'DEPARTMENT'),
      DESIGNATION: mastersForNew(masters, 'DESIGNATION'),
      WORK_LOCATION: mastersForNew(masters, 'WORK_LOCATION'),
      LEAVE_SCHEME: mastersForNew(masters, 'LEAVE_SCHEME'),
      EMP_STATUS: mastersForNew(masters, 'EMP_STATUS'),
      GENDER: mastersForNew(masters, 'GENDER'),
    },
    structures: structures.filter((s) => s.active || s.code === curStruct).map((s) => ({
      ...s, label: s.active ? s.name : s.name + ' (no longer in the list)',
    })),
    defaultStructure: await setting(db, 'PAY_DEFAULT_STRUCTURE', 'STD'),
  });
}

async function listEmployees(db, url) {
  const q = (url.searchParams.get('q') || '').trim();
  const filter = url.searchParams.get('filter') || 'active';
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = 40;
  const counts = await db.prepare(`
    SELECT
      SUM(CASE WHEN COALESCE(m.attribute,'') != 'EXITED' THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN m.attribute = 'EXITED' THEN 1 ELSE 0 END) AS exited,
      COUNT(*) AS total
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
  `).first();
  if (q) {
    const exact = await db.prepare(`
      SELECT e.*, COALESCE(m.attribute,'') AS attribute
      FROM employees e LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
      WHERE e.employee_id = ?
    `).bind(q.toUpperCase()).first();
    if (exact) {
      return json({ ok: true, items: [mapEmp(exact)], total: 1, page: 1, pageSize, counts });
    }
  }
  const like = '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  const where = `
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    WHERE (
      ? = '' OR e.employee_id LIKE ? ESCAPE '\\' OR e.name LIKE ? ESCAPE '\\'
      OR e.department LIKE ? ESCAPE '\\' OR e.mobile LIKE ? ESCAPE '\\' OR e.pan LIKE ? ESCAPE '\\'
    )
    AND (
      ? = 'all'
      OR (? = 'active' AND COALESCE(m.attribute,'') != 'EXITED')
      OR (? = 'exited' AND m.attribute = 'EXITED')
    )
  `;
  const binds = [q, like, like, like, like, like, filter, filter, filter];
  const totalRow = await db.prepare('SELECT COUNT(*) AS n ' + where).bind(...binds).first();
  const rows = await db.prepare(
    'SELECT e.*, COALESCE(m.attribute,\'\') AS attribute ' + where + ' ORDER BY e.employee_id LIMIT ? OFFSET ?',
  ).bind(...binds, pageSize, (page - 1) * pageSize).all();
  return json({
    ok: true, items: rows.results.map(mapEmp), total: Number(totalRow.n) || 0, page, pageSize, counts,
  });
}

async function getEmployee(db, id) {
  const row = await db.prepare(`
    SELECT e.*, COALESCE(m.attribute,'') AS attribute FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    WHERE e.employee_id = ?
  `).bind(id.toUpperCase()).first();
  if (!row) return json({ ok: false, message: 'Employee not found.' }, 404);
  return json({ ok: true, employee: mapEmp(row) });
}

async function createEmployee(db, b) {
  const v = await validateForSave(db, b, '');
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, warnings: v.warnings }, 400);
  const [id] = await allocateIds(db, 1);
  const ts = nowIso();
  await db.prepare(EMP_INSERT).bind(...empBinds(id, b, ts)).run();
  return json({ ok: true, employeeId: id, warnings: v.warnings, message: 'Added ' + id + '.' });
}
async function updateEmployee(db, id, b) {
  id = id.toUpperCase();
  const prev = await db.prepare('SELECT created_at FROM employees WHERE employee_id = ?').bind(id).first();
  if (!prev) return json({ ok: false, message: 'Employee not found.' }, 404);
  const v = await validateForSave(db, b, id);
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, warnings: v.warnings }, 400);
  const ts = nowIso();
  await db.prepare(`UPDATE employees SET
    name=?, designation=?, department=?, work_location=?, leave_scheme=?, emp_status=?,
    date_of_joining=?, date_of_birth=?, date_of_confirmation=?, date_of_leaving=?, reason_for_leaving=?,
    mobile=?, email=?, pan=?, aadhaar=?, gender=?, ctc=?, pf_eligible=?, esic_eligible=?, structure_code=?,
    uan=?, esic_ip=?, bank_name=?, account_no=?, ifsc=?, reporting_manager=?, updated_at=?
    WHERE employee_id=?`).bind(
    b.name.trim(), b.designation, b.department, b.workLocation, b.leaveScheme, b.empStatus,
    b.dateOfJoining, b.dateOfBirth, b.dateOfConfirmation || '', b.dateOfLeaving || '', b.reasonForLeaving || '',
    b.mobile, b.email || '', (b.pan || '').toUpperCase(), b.aadhaar || '', b.gender || '',
    num(b.ctc), b.pfEligible ? 1 : 0, b.esicEligible ? 1 : 0, (b.structureCode || 'STD').toUpperCase(),
    b.uan || '', b.esicIp || '', b.bankName || '', b.accountNo || '', (b.ifsc || '').toUpperCase(),
    (b.reportingManager || '').toUpperCase(), ts, id,
  ).run();
  return json({ ok: true, employeeId: id, warnings: v.warnings, message: 'Saved ' + id + '.' });
}

async function importPreview(db, b) {
  const parsed = csvObjects(b.csv || '');
  if (parsed.error) return json({ ok: false, message: parsed.error }, 400);
  const slice = parsed.records.slice(0, 300);
  const out = [];
  for (const rec of slice) {
    const emp = recordToEmployee(rec);
    const v = await validateForSave(db, emp, '');
    out.push({ line: rec._line, ok: v.errors.length === 0, errors: v.errors, warnings: v.warnings, name: emp.name });
  }
  const ready = out.filter((r) => r.ok).length;
  return json({
    ok: true, rows: out, ready, blocked: out.length - ready,
    truncated: parsed.records.length > 300,
    message: ready + ' ready, ' + (out.length - ready) + ' with errors.',
  });
}
async function importApply(db, b) {
  const parsed = csvObjects(b.csv || '');
  if (parsed.error) return json({ ok: false, message: parsed.error }, 400);
  const start = Number(b.startLine) || 0;
  const pending = [];
  let lastLine = start;
  for (const rec of parsed.records) {
    if (rec._line < start) continue;
    const emp = recordToEmployee(rec);
    const v = await validateForSave(db, emp, '');
    if (v.errors.length) return json({ ok: false, message: 'Nothing imported — row ' + rec._line + ': ' + v.errors[0], errors: v.errors }, 400);
    pending.push(emp);
    lastLine = rec._line;
    if (pending.length >= 25) break;
  }
  if (!pending.length) return json({ ok: true, inserted: 0, more: false, message: 'Nothing to import.' });
  const ids = await allocateIds(db, pending.length);
  const ts = nowIso();
  const stmts = pending.map((emp, i) => db.prepare(EMP_INSERT).bind(...empBinds(ids[i], emp, ts)));
  await db.batch(stmts);
  const more = parsed.records.some((r) => r._line > lastLine);
  return json({
    ok: true, inserted: ids.length, ids, more, nextLine: lastLine + 1,
    message: 'Imported ' + ids.length + ' employees: ' + ids[0] + (ids.length > 1 ? ' to ' + ids[ids.length - 1] : '') + '.',
  });
}

async function synthetic(db, b) {
  const count = Math.max(0, Math.min(25, Number(b.count) || 0));
  if (!count) return json({ ok: false, message: 'count must be 1 to 25 per call.' }, 400);
  const masters = await loadMasters(db);
  const departments = masters.filter((m) => m.kind === 'DEPARTMENT' && m.active).map((m) => m.name);
  const prefix = await setting(db, 'EMP_ID_PREFIX', 'DRM');
  const pad = Number(await setting(db, 'EMP_ID_PAD_WIDTH', '3')) || 3;
  const ids = await allocateIds(db, count);
  const ts = nowIso();
  const stmts = [];
  ids.forEach((id) => {
    const seq = Number(id.split('-').pop());
    const emp = buildSyntheticEmployee(seq, { prefix, pad, departments, dateOfJoining: b.dateOfJoining || '2024-04-01' });
    stmts.push(db.prepare(EMP_INSERT).bind(...empBinds(id, emp, ts)));
  });
  await db.batch(stmts);
  return json({ ok: true, inserted: ids.length, ids, message: 'Added ' + ids.length + ' synthetic employees.' });
}

async function listRuns(db) {
  const rows = await db.prepare('SELECT * FROM runs ORDER BY year DESC, month DESC').all();
  const items = [];
  for (const r of rows.results) {
    const s = await summary(db, r.run_id);
    items.push(publicRun(r, s));
  }
  return json({ ok: true, runs: items });
}
function publicRun(r, s) {
  return {
    runId: r.run_id, month: r.month, year: r.year, period: r.period, status: r.status,
    totalDays: r.total_days, reopenCount: r.reopen_count, reopenedAt: r.reopened_at,
    grossBeforeReopen: r.gross_before_reopen, finalizedAt: r.finalized_at, generatedAt: r.generated_at,
    employees: s.employees, gross: s.gross, deductions: s.deductions, netPayable: s.netPayable,
    hold: s.hold, employerCost: s.employerCost, errors: s.errors,
  };
}

async function openRun(db, b) {
  const month = Number(b.month);
  const year = Number(b.year);
  if (!(month >= 1 && month <= 12)) return json({ ok: false, message: 'Month must be 1-12.' }, 400);
  if (!(year >= 2000 && year <= 2100)) return json({ ok: false, message: 'Year looks wrong.' }, 400);
  const den = denominatorFor(month, year, b.days === undefined || b.days === '' ? '' : b.days);
  if (den.error) return json({ ok: false, message: den.error }, 400);
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  if (!v.ok) return json({ ok: false, message: 'Payroll setup needs fixing.', errors: v.errors, warnings: v.warnings }, 400);
  const id = runId(month, year);
  const existing = await getRun(db, id);
  if (existing && existing.status === 'Finalized') {
    return json({ ok: false, message: id + ' is finalized. Reopen it before generating again.' }, 400);
  }
  const bounds = monthPad(month, year);
  if (existing && b.regenerate) {
    await db.batch([
      db.prepare('DELETE FROM run_lines WHERE run_id = ?').bind(id),
      db.prepare('DELETE FROM register WHERE run_id = ?').bind(id),
      db.prepare('UPDATE runs SET total_days = ?, period = ?, generated_at = ? WHERE run_id = ?')
        .bind(den.days, periodLabel(month, year), nowIso(), id),
    ]);
  } else if (!existing) {
    await db.prepare(
      'INSERT INTO runs (run_id, month, year, period, status, total_days, reopen_count, reopened_at, generated_at, finalized_at) VALUES (?, ?, ?, ?, \'Draft\', ?, 0, \'\', ?, \'\')',
    ).bind(id, month, year, periodLabel(month, year), den.days, nowIso()).run();
  }
  const pending = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(id, bounds.end, bounds.start).first();
  const s = await summary(db, id);
  return json({
    ok: true, runId: id, period: periodLabel(month, year), totalDays: den.days,
    pending: Number(pending.n) || 0, chunk: CHUNK, totals: s, warnings: v.warnings,
    message: 'Generating ' + periodLabel(month, year) + ' (' + den.days + '-day month).',
  });
}

async function computeChunk(db, runId, b) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status === 'Finalized') return json({ ok: false, message: 'This month is finalized.' }, 400);
  const limit = Math.max(1, Math.min(CHUNK, Number(b.limit) || CHUNK));
  const bounds = monthPad(run.month, run.year);
  const rows = await db.prepare(`
    SELECT e.*, COALESCE(m.attribute,'') AS attribute
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
    ORDER BY e.employee_id LIMIT ?
  `).bind(runId, bounds.end, bounds.start, limit).all();
  const bundle = await loadBundle(db);
  await computeRows(db, run, bundle, rows.results.map((r) => ({ ...r, payable_days: run.total_days, hold: 0 })));
  const pending = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(runId, bounds.end, bounds.start).first();
  const s = await summary(db, runId);
  const left = Number(pending.n) || 0;
  return json({
    ok: true, processed: rows.results.length, pending: left, done: left === 0, totals: s,
    message: left === 0
      ? 'Generated ' + run.period + ' (' + run.total_days + '-day month) — ' + s.employees + ' employees, gross ' + s.gross + '.'
      : 'Computed ' + rows.results.length + '. ' + left + ' still to do.',
  });
}

async function runDetail(db, runId, url) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = 25;
  const s = await summary(db, runId);
  const lines = await db.prepare(`
    SELECT employee_id, name, emp_status, ctc, structure_code, payable_days, hold, gross, deductions,
      net_pay, net_payable, employer_cost, warnings, errors, line_status
    FROM run_lines WHERE run_id = ? ORDER BY employee_id LIMIT ? OFFSET ?
  `).bind(runId, pageSize, (page - 1) * pageSize).all();
  const ids = lines.results.map((l) => l.employee_id);
  const extras = await extrasFor(db, runId, ids);
  const bundle = await loadBundle(db);
  const miscHeads = bundle.heads.filter((h) => h.active && h.headType === 'Miscellaneous' && (h.series === 'E' || h.series === 'D'));
  return json({
    ok: true, run: publicRun(run, s), page, pageSize, total: s.employees,
    miscHeads: miscHeads.map((h) => ({ code: h.code, name: h.name, series: h.series })),
    lines: lines.results.map((l) => ({
      employeeId: l.employee_id, name: l.name, empStatus: l.emp_status, ctc: l.ctc,
      structureCode: l.structure_code, payableDays: l.payable_days, hold: l.hold,
      gross: l.gross, deductions: l.deductions, netPay: l.net_pay, netPayable: l.net_payable,
      employerCost: l.employer_cost, warnings: l.warnings, errors: l.errors, lineStatus: l.line_status,
      extras: extras[l.employee_id] || [],
    })),
  });
}

async function saveLines(db, runId, b) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status === 'Finalized') return json({ ok: false, message: runId + ' is finalized. It cannot be changed.' }, 400);
  const edits = (b.lines || []).slice(0, CHUNK);
  const bundle = await loadBundle(db);
  const miscHeads = {};
  bundle.heads.forEach((h) => {
    if (h.active && h.headType === 'Miscellaneous' && (h.series === 'E' || h.series === 'D')) miscHeads[h.code] = h;
  });
  let capped = false;
  for (const edit of edits) {
    const id = String(edit.employeeId || '').toUpperCase();
    const row = await db.prepare(`
      SELECT e.*, COALESCE(m.attribute,'') AS attribute FROM employees e
      LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
      WHERE e.employee_id = ?
    `).bind(id).first();
    const line = await db.prepare('SELECT payable_days, hold FROM run_lines WHERE run_id = ? AND employee_id = ?').bind(runId, id).first();
    if (!row || !line) return json({ ok: false, message: id + ' is not in this payroll month.' }, 400);
    let pd = edit.payableDays === undefined ? line.payable_days : Number(edit.payableDays);
    let hold = edit.hold === undefined ? line.hold : Number(edit.hold);
    if (Number.isNaN(pd) || pd < 0) return json({ ok: false, message: id + ': payable days must be a number of 0 or more.' }, 400);
    if (pd > run.total_days) { pd = run.total_days; capped = true; }
    if (Number.isNaN(hold) || hold < 0) return json({ ok: false, message: id + ': hold must be a number of 0 or more.' }, 400);
    if (edit.extras) {
      const cleaned = cleanExtras(edit.extras, miscHeads);
      if (cleaned.errors.length) return json({ ok: false, message: cleaned.errors[0], errors: cleaned.errors }, 400);
      await db.prepare('DELETE FROM run_extras WHERE run_id = ? AND employee_id = ?').bind(runId, id).run();
      if (cleaned.clean.length) {
        await db.batch(cleaned.clean.map((c) => db.prepare(
          'INSERT INTO run_extras (run_id, employee_id, code, amount) VALUES (?, ?, ?, ?)',
        ).bind(runId, id, c.code, c.amount)));
      }
    }
    await computeRows(db, run, bundle, [{ ...row, payable_days: pd, hold }]);
  }
  const s = await summary(db, runId);
  return json({
    ok: true, totals: s,
    message: 'Saved ' + edits.length + ' row' + (edits.length === 1 ? '' : 's') + '.' + (capped ? ' Payable days were capped at ' + run.total_days + '.' : ''),
  });
}

async function pendingEligible(db, run) {
  const bounds = monthPad(run.month, run.year);
  const row = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(run.run_id, bounds.end, bounds.start).first();
  return Number(row.n) || 0;
}

async function finalizeRun(db, runId) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status === 'Finalized') return json({ ok: true, message: run.period + ' is already finalized.' });
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  if (!v.ok) return json({ ok: false, message: 'Payroll setup needs fixing.', errors: v.errors }, 400);
  const left = await pendingEligible(db, run);
  if (left) return json({ ok: false, message: 'Compute has not finished — ' + left + ' employee(s) are still pending.' }, 400);
  const s = await summary(db, runId);
  if (s.errors) {
    const badRows = await db.prepare(
      "SELECT employee_id, errors FROM run_lines WHERE run_id = ? AND errors != '' LIMIT 8",
    ).bind(runId).all();
    return json({
      ok: false,
      message: 'Cannot finalize — ' + s.errors + ' employee(s) have errors.',
      errors: badRows.results.map((r) => r.employee_id + ': ' + r.errors),
    }, 400);
  }
  const ts = nowIso();
  await db.batch([
    db.prepare("UPDATE runs SET status = 'Finalized', finalized_at = ? WHERE run_id = ?").bind(ts, runId),
    db.prepare("UPDATE run_lines SET line_status = 'Finalized' WHERE run_id = ?").bind(runId),
  ]);
  return json({ ok: true, totals: s, message: run.period + ' finalized and frozen. ' + s.employees + ' employees, net payable ' + s.netPayable + '.' });
}

async function reopenRun(db, runId, b) {
  if (String(b.phrase || '') !== 'REOPEN') return json({ ok: false, message: 'Not reopened. Type REOPEN to confirm.' }, 400);
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status !== 'Finalized') return json({ ok: false, message: 'Only a finalized month can be reopened.' }, 400);
  const s = await summary(db, runId);
  await db.batch([
    db.prepare(`UPDATE runs SET status = 'Draft', reopen_count = reopen_count + 1, reopened_at = ?, gross_before_reopen = ? WHERE run_id = ?`)
      .bind(nowIso(), s.gross, runId),
    db.prepare("UPDATE run_lines SET line_status = CASE WHEN errors = '' THEN 'Draft' ELSE 'Error' END WHERE run_id = ?").bind(runId),
  ]);
  const after = await summary(db, runId);
  return json({
    ok: true, totals: after,
    message: run.period + ' is a draft again. Reissue payslips after you finalize. List gross and detail gross both read ' + after.gross + '.',
  });
}

async function slip(db, runId, employeeId) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  const line = await db.prepare('SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?')
    .bind(runId, employeeId.toUpperCase()).first();
  if (!line) return json({ ok: false, message: 'Employee is not in this month.' }, 404);
  const company = await companyRow(db);
  const snap = JSON.parse(line.snapshot || '{}');
  const fyStart = Number(await setting(db, 'FY_START_MONTH', '4')) || 4;
  const priors = priorRunIds(run.year, run.month, fyStart);
  let reg = [];
  let sums = [];
  if (priors.length) {
    const ph = priors.map(() => '?').join(',');
    const fin = await db.prepare(`SELECT run_id, period FROM runs WHERE status = 'Finalized' AND run_id IN (${ph}) ORDER BY run_id`)
      .bind(...priors).all();
    const ids = fin.results.map((r) => r.run_id);
    if (ids.length) {
      const ph2 = ids.map(() => '?').join(',');
      reg = (await db.prepare(`SELECT code, series, amount, run_id FROM register WHERE employee_id = ? AND run_id IN (${ph2})`)
        .bind(line.employee_id, ...ids).all()).results;
      const lineRows = await db.prepare(`SELECT run_id, gross, deductions, net_payable FROM run_lines WHERE employee_id = ? AND run_id IN (${ph2})`)
        .bind(line.employee_id, ...ids).all();
      const periodOf = {};
      fin.results.forEach((r) => { periodOf[r.run_id] = r.period; });
      sums = lineRows.results.map((r) => ({
        gross: r.gross, deductions: r.deductions, netPayable: r.net_payable, period: periodOf[r.run_id] || '',
      }));
    }
  }
  const current = {
    earnings: snap.earnings || [],
    deductions: snap.deductions || [],
    totals: snap.totals || { grossEarnings: line.gross, totalDeductions: line.deductions, netPayable: line.net_payable },
    period: run.period,
  };
  const ytd = sumYtd(reg, sums, current, fyFor(run.year, run.month, fyStart));
  const view = buildSlip({
    period: run.period, status: run.status, company, ytd,
    employee: {
      employeeId: line.employee_id, name: line.name, designation: line.designation, department: line.department,
      dateOfJoining: line.doj, workLocation: line.location, pan: line.pan, uan: line.uan,
      esicIp: line.esic_ip || '', bankName: line.bank_name, accountNo: line.account_no,
    },
    earnings: snap.earnings || [], deductions: snap.deductions || [],
    totals: snap.totals || {},
  });
  view.ctc = line.ctc;
  view.empStatus = line.emp_status;
  view.wordsCheck = amountInWords(view.totals.netPayable);
  return json({ ok: true, slip: view });
}

async function paste(db, runId, mode, b) {
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status === 'Finalized') return json({ ok: false, message: runId + ' is finalized. It cannot be changed.' }, 400);
  const parsed = parsePaste(b.text || '');
  if (parsed.error) return json({ ok: false, message: parsed.error, errors: [parsed.error] }, 400);
  const lines = await db.prepare('SELECT employee_id, name, payable_days, hold FROM run_lines WHERE run_id = ?').bind(runId).all();
  const lineObjs = lines.results.map((l) => ({ employeeId: l.employee_id, name: l.name, payableDays: l.payable_days, hold: l.hold }));
  const bundle = await loadBundle(db);
  const miscHeads = {};
  bundle.heads.forEach((h) => {
    if (h.active && h.headType === 'Miscellaneous' && (h.series === 'E' || h.series === 'D')) miscHeads[h.code] = h;
  });
  const current = {};
  const ex = await db.prepare('SELECT employee_id, code, amount FROM run_extras WHERE run_id = ?').bind(runId).all();
  ex.results.forEach((r) => { (current[r.employee_id] = current[r.employee_id] || []).push({ code: r.code, amount: r.amount }); });
  const v = validatePaste(parsed, lineObjs, current, miscHeads, run.total_days);
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, layout: parsed.layout }, 400);
  if (mode === 'preview') return json({ ok: true, layout: parsed.layout, changes: v.changes, errors: [] });
  const slice = v.changes.slice(0, CHUNK);
  if (parsed.layout === 'attendance') {
    await saveLines(db, runId, { lines: slice.map((c) => ({ employeeId: c.employeeId, payableDays: c.payableDays, hold: c.hold })) });
  } else {
    const byEmp = {};
    slice.forEach((c) => { (byEmp[c.employeeId] = byEmp[c.employeeId] || []).push(c); });
    for (const emp of Object.keys(byEmp)) {
      const merged = (current[emp] || []).map((x) => ({ ...x }));
      byEmp[emp].forEach((c) => {
        const i = merged.findIndex((x) => x.code === c.code);
        if (c.amount > 0) {
          if (i >= 0) merged[i].amount = c.amount; else merged.push({ code: c.code, amount: c.amount });
        } else if (i >= 0) merged.splice(i, 1);
      });
      await saveLines(db, runId, { lines: [{ employeeId: emp, extras: merged }] });
    }
  }
  const s = await summary(db, runId);
  return json({
    ok: true, applied: slice.length, remaining: v.changes.length - slice.length, totals: s,
    message: 'Applied ' + slice.length + ' change(s).',
  });
}

async function emailSettings(env) {
  const db = env.DB;
  const mode = (await setting(db, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  const cap = Number(await setting(db, 'TEST_EMAIL_CAP', '100'));
  const sent = Number((await db.prepare('SELECT test_sent FROM email_counter WHERE id = 1').first()).test_sent) || 0;
  const dailyLimit = Number(await setting(db, 'EMAIL_DAILY_LIMIT', '500')) || 500;
  return json({
    ok: true, mode, cap, sent, dailyLimit,
    testEmail: env.TEST_EMAIL || TEST_EMAIL_DEFAULT,
    productionPhrase: PRODUCE,
    note: 'Test mode replaces every recipient. Production stays off until you type the confirmation phrase. The daily send limit (default 500) is the Gmail account cap, separate from the lifetime test cap.',
  });
}
async function saveEmailSettings(db, b) {
  if (b.cap !== undefined) {
    const cap = Math.max(0, Math.min(100000, Number(b.cap)));
    if (Number.isNaN(cap)) return json({ ok: false, message: 'Cap must be a number.' }, 400);
    await putSetting(db, 'TEST_EMAIL_CAP', cap);
  }
  if (b.dailyLimit !== undefined) {
    const daily = Math.max(1, Math.min(2000, Number(b.dailyLimit)));
    if (Number.isNaN(daily)) return json({ ok: false, message: 'Daily limit must be a number.' }, 400);
    await putSetting(db, 'EMAIL_DAILY_LIMIT', daily);
  }
  if (b.minutes !== undefined) await putSetting(db, 'SESSION_TIMEOUT_MINUTES', sessionMinutes(b.minutes));
  if (b.mode) {
    const mode = b.mode === 'production' ? 'production' : 'test';
    const phrase = String(b.phrase || '');
    if (mode === 'production' && phrase !== PRODUCE) {
      return json({ ok: false, message: 'Production email stays off. Type ' + PRODUCE + ' to confirm.' }, 400);
    }
    if (mode === 'test' && phrase !== DISABLE && phrase !== '') {
      return json({ ok: false, message: 'To leave production, type ' + DISABLE + '.' }, 400);
    }
    if (mode === 'test' && (await setting(db, 'EMAIL_MODE', 'test')) === 'production' && phrase !== DISABLE) {
      return json({ ok: false, message: 'Type ' + DISABLE + ' to turn production email off.' }, 400);
    }
    await putSetting(db, 'EMAIL_MODE', mode);
  }
  return json({
    ok: true,
    mode: await setting(db, 'EMAIL_MODE', 'test'),
    cap: Number(await setting(db, 'TEST_EMAIL_CAP', '100')),
    dailyLimit: Number(await setting(db, 'EMAIL_DAILY_LIMIT', '500')),
  });
}

async function ensureMonthFolder(env, folderPath) {
  try {
    const res = await fetch(env.RELAY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.RELAY_SECRET, action: 'ensureFolder', folderPath }),
    });
    const data = await res.json().catch(() => ({}));
    return data && data.ok && data.folderId ? String(data.folderId) : '';
  } catch (err) {
    return '';
  }
}

async function createJob(request, env, runId, b) {
  const db = env.DB;
  await ensureJobSchema(db);
  const run = await getRun(db, runId);
  if (!run) return json({ ok: false, message: 'Run not found.' }, 404);
  if (run.status !== 'Finalized') {
    return json({ ok: false, message: 'Payslip files are made only from a finalized month. Finalize the month first.' }, 400);
  }
  const limit = b.limit === undefined || b.limit === null || b.limit === '' ? null : Math.max(1, Number(b.limit));
  const shards = Math.max(1, Math.min(25, Number(b.shards) || 4));
  const sendEmail = !!b.sendEmail;
  const lines = await db.prepare('SELECT employee_id FROM run_lines WHERE run_id = ? ORDER BY employee_id').bind(runId).all();
  let ids = lines.results.map((r) => r.employee_id);
  if (limit) ids = ids.slice(0, limit);
  const token = randomToken();
  const jobId = 'JOB-' + Date.now().toString(36) + '-' + token.slice(0, 8);
  const ts = nowIso();
  const expires = tokenExpiresAt(ts);
  await db.prepare(`INSERT INTO jobs (
      job_id, run_id, kind, status, token_hash, send_email, limit_n, test_override, shards, with_ytd,
      dispatch_error, token_expires_at, finished_at, created_at, updated_at
    ) VALUES (?, ?, 'payslip', 'running', ?, ?, ?, ?, ?, ?, '', ?, '', ?, ?)`).bind(
    jobId, runId, await sha256(token), sendEmail ? 1 : 0, limit, String(b.testOverride || ''), shards, b.withYtd ? 1 : 0, expires, ts, ts,
  ).run();
  const existing = await db.prepare(
    'SELECT employee_id, status, emailed_at, drive_file_id FROM job_items WHERE run_id = ? AND kind = \'payslip\'',
  ).bind(runId).all();
  const have = {};
  existing.results.forEach((r) => { have[r.employee_id] = r; });
  const planned = ids.map((id) => {
    const prev = have[id];
    const stale = !!(prev && prev.status === 'emailed' && run.finalized_at && prev.emailed_at && prev.emailed_at < run.finalized_at);
    return {
      id,
      exists: !!prev,
      status: prev ? prev.status : '',
      driveFileId: prev ? (prev.drive_file_id || '') : '',
      stale,
      prev,
    };
  });
  const plan = planJobQueue(planned, { sendEmail });
  const stmts = [];
  for (const row of plan.queued) {
    if (!row.exists) {
      stmts.push(db.prepare(`INSERT INTO job_items (job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at)
        VALUES (?, ?, ?, 'payslip', 'pending', 0, '', '', ?, ?)`).bind(jobId, runId, row.id, ts, ts));
    } else {
      const status = row.stale ? 'pending' : (row.status === 'failed' ? 'pending' : row.status);
      const drive = row.stale ? '' : row.driveFileId;
      stmts.push(db.prepare(`UPDATE job_items SET job_id = ?, status = ?, drive_file_id = ?, updated_at = ?, last_error = ''
        WHERE run_id = ? AND employee_id = ? AND kind = 'payslip'`).bind(jobId, status === 'emailed' ? 'pending' : status, drive, ts, runId, row.id));
    }
  }
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
  const queued = plan.queued.length;
  if (!queued) {
    await db.prepare(`UPDATE jobs SET status = 'done', token_hash = '', finished_at = ?, updated_at = ? WHERE job_id = ?`)
      .bind(ts, ts, jobId).run();
    return json({
      ok: true, jobId, queued: 0, shards, dispatched: false, dispatchError: '',
      message: plan.message,
    });
  }
  let folderId = '';
  if (env.RELAY_URL && env.RELAY_SECRET) {
    folderId = await ensureMonthFolder(env, folderPathFor(runId, run.period));
    if (folderId) {
      await db.prepare('UPDATE jobs SET folder_id = ? WHERE job_id = ?').bind(folderId, jobId).run();
    }
  }
  const wantGithub = b.dispatcher === 'github';
  const dispatch = wantGithub && b.dispatch !== false;
  let dispatched = false;
  let dispatchError = '';
  if (dispatch && env.GH_TOKEN) {
    const workerUrl = new URL(request.url).origin;
    const gh = await fetch('https://api.github.com/repos/' + GH_REPO + '/actions/workflows/payslips.yml/dispatches', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.GH_TOKEN,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'dream-payroll',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref: env.GH_REF || 'main',
        inputs: { job_id: jobId, job_token: token, worker_url: workerUrl, shards: String(shards) },
      }),
    });
    if (gh.status === 204) dispatched = true;
    else dispatchError = gh.status + ' ' + (await gh.text()).slice(0, 240);
  } else if (dispatch && !env.GH_TOKEN) {
    dispatchError = 'GH_TOKEN is not set, so the workflow was not started.';
  }
  if (dispatchError) {
    await db.prepare('UPDATE jobs SET dispatch_error = ?, updated_at = ? WHERE job_id = ?').bind(dispatchError, nowIso(), jobId).run();
  }
  const payload = {
    ok: true, jobId, queued, shards, dispatched, dispatchError,
    message: 'Job ' + jobId + ' queued for ' + queued + ' employee(s).',
    folderId,
  };
  if (!dispatched) payload.runnerToken = token;
  return json(payload);
}

async function jobProgress(db, jobId) {
  const job = await db.prepare('SELECT job_id, run_id, status, send_email, shards, with_ytd, dispatch_error, created_at, updated_at, limit_n FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) return json({ ok: false, message: 'Job not found.' }, 404);
  const counts = await db.prepare('SELECT status, COUNT(*) AS n FROM job_items WHERE job_id = ? GROUP BY status').bind(jobId).all();
  const runCounts = await db.prepare('SELECT status, COUNT(*) AS n FROM job_items WHERE run_id = ? AND kind = \'payslip\' GROUP BY status').bind(job.run_id).all();
  const metrics = await db.prepare('SELECT shard, payload, created_at FROM job_metrics WHERE job_id = ? ORDER BY shard').bind(jobId).all();
  const logs = await db.prepare('SELECT at, shard, message FROM job_logs WHERE job_id = ? ORDER BY id DESC LIMIT 80').bind(jobId).all();
  const map = (rows) => {
    const o = {};
    rows.forEach((r) => { o[r.status] = r.n; });
    return o;
  };
  return json({
    ok: true,
    job: {
      jobId: job.job_id, runId: job.run_id, sendEmail: !!job.send_email, shards: job.shards,
      withYtd: !!job.with_ytd, dispatchError: job.dispatch_error, createdAt: job.created_at, limit: job.limit_n,
    },
    counts: map(counts.results),
    runCounts: map(runCounts.results),
    metrics: metrics.results.map((m) => ({ shard: m.shard, ...(JSON.parse(m.payload || '{}')), at: m.created_at })),
    logs: logs.results,
  });
}
async function jobItemsPage(db, jobId, url) {
  const job = await db.prepare('SELECT run_id FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) return json({ ok: false, message: 'Job not found.' }, 404);
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = 50;
  const total = await db.prepare('SELECT COUNT(*) AS n FROM job_items WHERE run_id = ? AND kind = \'payslip\'').bind(job.run_id).first();
  const rows = await db.prepare(`SELECT employee_id, status, attempts, last_error, drive_file_id, updated_at, emailed_at
    FROM job_items WHERE run_id = ? AND kind = 'payslip' ORDER BY employee_id LIMIT ? OFFSET ?`)
    .bind(job.run_id, pageSize, (page - 1) * pageSize).all();
  return json({ ok: true, total: Number(total.n) || 0, page, pageSize, items: rows.results });
}
async function jobCsvExport(db, jobId) {
  const job = await db.prepare('SELECT run_id FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) return json({ ok: false, message: 'Job not found.' }, 404);
  const rows = await db.prepare(`SELECT employee_id, status, attempts, last_error, drive_file_id, updated_at
    FROM job_items WHERE run_id = ? AND kind = 'payslip' ORDER BY employee_id`).bind(job.run_id).all();
  const lines = ['employee_id,status,attempts,last_error,drive_file_id,updated_at'];
  rows.results.forEach((r) => {
    lines.push([r.employee_id, r.status, r.attempts, '"' + String(r.last_error || '').replace(/"/g, '""') + '"', r.drive_file_id, r.updated_at].join(','));
  });
  return new Response(lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="' + jobId + '-status.csv"' },
  });
}

async function dispatchJob(request, env, job, token, shards) {
  if (!env.GH_TOKEN) return 'GH_TOKEN is not set, so the workflow was not started.';
  const gh = await fetch('https://api.github.com/repos/' + GH_REPO + '/actions/workflows/payslips.yml/dispatches', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.GH_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dream-payroll',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ref: env.GH_REF || 'main',
      inputs: {
        job_id: job.job_id, job_token: token,
        worker_url: new URL(request.url).origin, shards: String(shards),
      },
    }),
  });
  if (gh.status === 204) return '';
  return gh.status + ' ' + (await gh.text()).slice(0, 240);
}

async function retryJob(request, env, jobId) {
  const db = env.DB;
  await ensureJobSchema(db);
  const job = await db.prepare('SELECT * FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) return json({ ok: false, message: 'Job not found.' }, 404);
  const token = randomToken();
  const ts = nowIso();
  await db.prepare(`UPDATE jobs SET token_hash = ?, status = 'running', token_expires_at = ?, finished_at = '', updated_at = ?, dispatch_error = '' WHERE job_id = ?`)
    .bind(await sha256(token), tokenExpiresAt(ts), ts, jobId).run();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ? WHERE job_id = ? AND status = 'failed'`)
    .bind(ts, jobId).run();
  const err = await dispatchJob(request, env, job, token, job.shards);
  if (err) await db.prepare('UPDATE jobs SET dispatch_error = ? WHERE job_id = ?').bind(err, jobId).run();
  const payload = { ok: true, jobId, dispatched: !err, dispatchError: err || '', message: 'Retry dispatched for items that are not yet emailed.' };
  if (err || !env.GH_TOKEN) payload.runnerToken = token;
  return json(payload);
}

async function requireJob(request, env, jobId, opts = {}) {
  await ensureJobSchema(env.DB);
  const header = request.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) throw bad(401, 'Missing job token');
  const job = await env.DB.prepare('SELECT * FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) throw bad(404, 'Job not found');
  const hashOk = !!job.token_hash && safeEqual(await sha256(token), job.token_hash);
  if (!hashOk) throw bad(401, 'Job token is not active.');
  const access = jobAccess({ ...job, token_hash: 'present' }, nowIso());
  if (!access.ok && !(opts.allowFinished && access.reason === 'finished')) {
    throw bad(401, 'Job token is not active.');
  }
  return job;
}

async function openWorkCount(db, job) {
  const send = !!job.send_email;
  const sql = send
    ? `SELECT COUNT(*) AS n FROM job_items WHERE job_id = ? AND (
         status IN ('pending', 'pdf_done', 'uploaded', 'email_deferred')
         OR (status = 'failed' AND attempts < ?)
       )`
    : `SELECT COUNT(*) AS n FROM job_items WHERE job_id = ? AND (
         status IN ('pending', 'pdf_done')
         OR (status = 'failed' AND attempts < ?)
       )`;
  const row = await db.prepare(sql).bind(job.job_id, MAX_ITEM_ATTEMPTS).first();
  return Number(row?.n) || 0;
}

async function finishJob(db, job) {
  if (job.status === 'done' || job.finished_at) return json({ ok: true, done: true });
  const open = await openWorkCount(db, job);
  if (open > 0) return json({ ok: true, done: false, open });
  const ts = nowIso();
  await db.prepare(`UPDATE jobs SET status = 'done', token_hash = '', finished_at = ?, updated_at = ? WHERE job_id = ?`)
    .bind(ts, ts, job.job_id).run();
  return json({ ok: true, done: true });
}

async function jobRoute(request, env, jobId, action) {
  const job = await requireJob(request, env, jobId, { allowFinished: action === 'finish' });
  const db = env.DB;
  if (action === 'relay' && request.method === 'GET') {
    if (!relaySecretAllowed(job, nowIso())) throw bad(403, 'Relay credentials are only available while the job is running.');
    return json({ ok: true, relayUrl: env.RELAY_URL || '', relaySecret: env.RELAY_SECRET || '' });
  }
  if (action === 'finish' && request.method === 'POST') return finishJob(db, job);
  if (action === 'shard' && request.method === 'GET') return shard(env, job, new URL(request.url));
  if (action === 'items' && request.method === 'POST') return reportItems(db, job, await readBody(request));
  if (action === 'reserve-emails' && request.method === 'POST') return reserveEmails(env, job, await readBody(request));
  if (action === 'release-emails' && request.method === 'POST') return releaseEmails(env, job, await readBody(request));
  if (action === 'metrics' && request.method === 'POST') return saveMetrics(db, job, await readBody(request));
  if (action === 'logs' && request.method === 'POST') return saveLogs(db, job, await readBody(request));
  return json({ ok: false, message: 'Not found' }, 404);
}

async function shard(env, job, url) {
  const db = env.DB;
  const shardNo = Number(url.searchParams.get('shard') || 0);
  const shards = Math.max(1, Number(url.searchParams.get('shards') || job.shards || 1));
  const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || 40)));
  const run = await getRun(db, job.run_id);
  const skipDeferred = url.searchParams.get('skipDeferred') === '1';
  const statuses = skipDeferred
    ? ['pending', 'failed', 'pdf_done', 'uploaded']
    : ['pending', 'failed', 'pdf_done', 'uploaded', 'email_deferred'];
  const ph = statuses.map(() => '?').join(',');
  const rows = await db.prepare(`
    SELECT employee_id, status, drive_file_id, attempts FROM job_items
    WHERE job_id = ? AND status IN (${ph})
      AND NOT (status = 'failed' AND attempts >= ?)
    ORDER BY employee_id
  `).bind(job.job_id, ...statuses, MAX_ITEM_ATTEMPTS).all();
  const mine = rows.results.filter((r) => shardOf(r.employee_id, shards) === shardNo && !attemptsExhausted(r));
  const sendEmail = !!job.send_email;
  const actionable = mine.filter((r) => {
    if (!sendEmail && (r.drive_file_id || r.status === 'uploaded' || r.status === 'email_deferred')) return false;
    return true;
  }).slice(0, limit);
  if (!actionable.length) return json({ ok: true, items: [], done: true, shard: shardNo, shards });
  const ids = actionable.map((r) => r.employee_id);
  const idPh = ids.map(() => '?').join(',');
  const lines = await db.prepare(`SELECT * FROM run_lines WHERE run_id = ? AND employee_id IN (${idPh})`).bind(job.run_id, ...ids).all();
  const byId = {};
  lines.results.forEach((l) => { byId[l.employee_id] = l; });
  const company = await companyRow(db);
  const mode = (await setting(db, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  const testEmail = env.TEST_EMAIL || TEST_EMAIL_DEFAULT;
  const items = actionable.map((item) => {
    const line = byId[item.employee_id];
    const snap = line ? JSON.parse(line.snapshot || '{}') : {};
    const slip = line ? buildSlip({
      period: run.period, status: 'Finalized', company,
      employee: {
        employeeId: line.employee_id, name: line.name, designation: line.designation, department: line.department,
        dateOfJoining: line.doj, workLocation: line.location, pan: line.pan, uan: line.uan,
        esicIp: line.esic_ip || '', bankName: line.bank_name, accountNo: line.account_no,
      },
      earnings: snap.earnings || [], deductions: snap.deductions || [], totals: snap.totals || {},
    }) : null;
    const hasFile = !!item.drive_file_id;
    let emailTo = '';
    if (mode === 'test') emailTo = testEmail;
    else emailTo = job.test_override || (line && line.email) || '';
    return {
      employeeId: item.employee_id,
      status: item.status,
      driveFileId: item.drive_file_id || '',
      action: !sendEmail ? 'upload' : (hasFile ? 'email' : 'full'),
      fileName: line ? payslipFileName(line.employee_id, line.name, run.run_id) : '',
      folderId: job.folder_id || '',
      folderPath: folderPathFor(run.run_id, run.period),
      emailTo, sendEmail,
      subject: 'Salary slip ' + run.period + ' — ' + item.employee_id,
      slip,
    };
  });
  return json({
    ok: true, done: false, shard: shardNo, shards, emailMode: mode, period: run.period,
    folderId: job.folder_id || '',
    runId: run.run_id, sendEmail, items,
  });
}

const RANK = { pending: 0, failed: 1, pdf_done: 2, uploaded: 3, email_deferred: 3, emailed: 5 };
function allowStatus(from, to) {
  if (from === 'emailed') return to === 'emailed';
  if (from === to) return true;
  if ((from === 'uploaded' || from === 'email_deferred') && (to === 'pending' || to === 'pdf_done')) return false;
  if (to === 'emailed' || to === 'email_deferred' || to === 'failed' || to === 'uploaded' || to === 'pdf_done' || to === 'pending') {
    return (RANK[to] ?? 0) >= (RANK[from] ?? 0) || to === 'failed' || from === 'failed';
  }
  return false;
}

async function reportItems(db, job, b) {
  const items = (b.items || []).slice(0, 40);
  const ts = nowIso();
  let accepted = 0;
  for (const it of items) {
    const id = String(it.employeeId || '').toUpperCase();
    const row = await db.prepare('SELECT status, drive_file_id FROM job_items WHERE run_id = ? AND employee_id = ? AND kind = \'payslip\'')
      .bind(job.run_id, id).first();
    if (!row) continue;
    const next = String(it.status || '');
    if (!allowStatus(row.status, next)) continue;
    if (row.status === 'emailed') continue;
    const drive = it.driveFileId || row.drive_file_id || '';
    await db.prepare(`UPDATE job_items SET status = ?, attempts = attempts + 1, last_error = ?, drive_file_id = ?, updated_at = ?,
      pdf_done_at = CASE WHEN ? = 'pdf_done' THEN ? ELSE pdf_done_at END,
      uploaded_at = CASE WHEN ? IN ('uploaded', 'email_deferred', 'emailed') AND uploaded_at = '' THEN ? ELSE uploaded_at END,
      emailed_at = CASE WHEN ? = 'emailed' THEN ? ELSE emailed_at END
      WHERE run_id = ? AND employee_id = ? AND kind = 'payslip' AND status != 'emailed'`).bind(
      next, String(it.lastError || '').slice(0, 500), drive, ts,
      next, ts, next, ts, next, ts, job.run_id, id,
    ).run();
    accepted++;
  }
  return json({ ok: true, accepted });
}

async function reserveEmails(env, job, b) {
  if (!job.send_email) return json({ ok: true, allowed: 0, reason: 'send_email is off' });
  const mode = (await setting(env.DB, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  const count = Math.max(0, Math.min(50, Number(b.count) || 0));
  if (mode === 'production') return json({ ok: true, allowed: count, mode });
  const cap = Number(await setting(env.DB, 'TEST_EMAIL_CAP', '100'));
  const row = await env.DB.prepare('SELECT test_sent FROM email_counter WHERE id = 1').first();
  const allow = reserveAllowance(Number(row.test_sent) || 0, count, cap);
  if (!allow) return json({ ok: true, allowed: 0, mode, cap, sent: Number(row.test_sent) || 0 });
  const res = await env.DB.prepare(
    'UPDATE email_counter SET test_sent = test_sent + ? WHERE id = 1 AND test_sent + ? <= ?',
  ).bind(allow, allow, cap).run();
  if (!res.meta?.changes) return json({ ok: true, allowed: 0, mode, cap });
  return json({ ok: true, allowed: allow, mode, cap });
}
async function releaseEmails(env, job, b) {
  const mode = (await setting(env.DB, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  if (mode !== 'test') return json({ ok: true, released: 0 });
  const n = Math.max(0, Math.min(50, Number(b.count) || 0));
  await env.DB.prepare('UPDATE email_counter SET test_sent = MAX(0, test_sent - ?) WHERE id = 1').bind(n).run();
  return json({ ok: true, released: n });
}
async function saveMetrics(db, job, b) {
  const payload = {
    renderMs: num(b.renderMs), renderCount: num(b.renderCount),
    uploadMs: num(b.uploadMs), uploadCount: num(b.uploadCount),
    emailMs: num(b.emailMs), emailCount: num(b.emailCount),
    deferred: num(b.deferred), failed: num(b.failed),
  };
  await db.prepare(`INSERT INTO job_metrics (job_id, shard, payload, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(job_id, shard) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at`)
    .bind(job.job_id, Number(b.shard) || 0, JSON.stringify(payload), nowIso()).run();
  return json({ ok: true });
}
async function saveLogs(db, job, b) {
  const messages = (b.messages || []).slice(0, 20).map((m) => String(m).slice(0, 500));
  if (!messages.length) return json({ ok: true });
  const ts = nowIso();
  await db.batch(messages.map((m) => db.prepare(
    'INSERT INTO job_logs (job_id, shard, at, message) VALUES (?, ?, ?, ?)',
  ).bind(job.job_id, Number(b.shard) || 0, ts, m)));
  return json({ ok: true });
}
