/**
 * Payslip generate and email, entirely on the Workers free plan.
 * Each invocation renders or sends one slip, then fetches itself to continue.
 * A one-minute cron restarts anything that stalled and resumes deferred mail
 * after the next UTC midnight.
 */
import { buildSlip } from '../../engine/payroll.js';
import {
  RELAY_CONCURRENCY, SLIPS_PER_INVOCATION, allowance, canStartEmail, emailRecipient,
  isQuotaError, nextUtcDay, shouldQueueEmail, shouldQueuePdf, utcDay,
} from '../../engine/pipeline.js';
import { COUNTER_BATCH, cronActions, isD1WriteLimit } from '../../engine/d1budget.js';
import { folderPathFor, payslipFileName } from '../../engine/util.js';

const PUBLIC_ORIGIN = 'https://dream-payroll.rdk-payroll.workers.dev';
const TEST_EMAIL_DEFAULT = 'office.corporatecentral@gmail.com';

function nowIso() { return new Date().toISOString(); }

function bad(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  let s = '';
  for (const b of new Uint8Array(buf)) s += b.toString(16).padStart(2, '0');
  return s;
}

function safeEqual(a, b) {
  const aa = String(a);
  const bb = String(b);
  let d = aa.length ^ bb.length;
  const n = Math.max(aa.length, bb.length);
  for (let i = 0; i < n; i++) d |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return d === 0;
}

async function setting(db, key, dflt = '') {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : dflt;
}

let schemaReady = false;
export async function ensurePipelineSchema(db) {
  if (schemaReady) return;
  const tables = await db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('pipeline_slots', 'email_daily')",
  ).all();
  const have = new Set((tables.results || []).map((r) => r.name));
  if (!have.has('pipeline_slots')) {
    await db.prepare(`CREATE TABLE pipeline_slots (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      inflight INTEGER NOT NULL DEFAULT 0
    )`).run();
  }
  const slot = await db.prepare('SELECT id FROM pipeline_slots WHERE id = 1').first();
  if (!slot) await db.prepare('INSERT INTO pipeline_slots (id, inflight) VALUES (1, 0)').run();
  if (!have.has('email_daily')) {
    await db.prepare(`CREATE TABLE email_daily (
      day TEXT PRIMARY KEY,
      sent INTEGER NOT NULL DEFAULT 0
    )`).run();
  }
  const limitRow = await db.prepare("SELECT key FROM settings WHERE key = 'EMAIL_DAILY_LIMIT'").first();
  if (!limitRow) {
    await db.prepare("INSERT INTO settings (key, value) VALUES ('EMAIL_DAILY_LIMIT', '500')").run();
  }
  const cols = await db.prepare('PRAGMA table_info(job_items)').all();
  const names = new Set((cols.results || []).map((c) => c.name));
  if (!names.has('deferred_until')) {
    await db.prepare("ALTER TABLE job_items ADD COLUMN deferred_until TEXT NOT NULL DEFAULT ''").run();
  }
  const jobCols = await db.prepare('PRAGMA table_info(jobs)').all();
  const jobNames = new Set((jobCols.results || []).map((c) => c.name));
  if (!jobNames.has('worker_origin')) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN worker_origin TEXT NOT NULL DEFAULT ''").run();
  }
  if (!jobNames.has('folder_id')) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN folder_id TEXT NOT NULL DEFAULT ''").run();
  }
  schemaReady = true;
}

async function pumpHeader(env, jobId) {
  if (!env.SESSION_SECRET) throw bad(503, 'SESSION_SECRET is not configured.');
  return sha256('pump:' + jobId + ':' + env.SESSION_SECRET);
}

export function originOf(request, env) {
  if (request) return new URL(request.url).origin;
  return env.WORKER_PUBLIC_URL || PUBLIC_ORIGIN;
}

async function acquire(db) {
  const res = await db.prepare(
    'UPDATE pipeline_slots SET inflight = inflight + 1 WHERE id = 1 AND inflight < ?',
  ).bind(RELAY_CONCURRENCY).run();
  return !!res.meta?.changes;
}

async function release(db) {
  await db.prepare('UPDATE pipeline_slots SET inflight = MAX(0, inflight - 1) WHERE id = 1 AND inflight > 0').run();
}

export async function payslipStatus(db, runId) {
  await ensurePipelineSchema(db);
  const lines = await db.prepare('SELECT COUNT(*) AS n FROM run_lines WHERE run_id = ?').bind(runId).first();
  const pdf = await db.prepare(`SELECT status, COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'payslip' GROUP BY status`).bind(runId).all();
  const mail = await db.prepare(`SELECT status, COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'email' GROUP BY status`).bind(runId).all();
  const files = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'payslip' AND drive_file_id != ''`).bind(runId).first();
  const count = (rows, status) => {
    const hit = (rows.results || []).find((r) => r.status === status);
    return hit ? Number(hit.n) : 0;
  };
  const generate = {
    total: Number(lines?.n) || 0,
    uploaded: Number(files?.n) || 0,
    pending: count(pdf, 'pending'),
    working: count(pdf, 'working'),
    failed: count(pdf, 'failed'),
  };
  const email = {
    queued: count(mail, 'pending') + count(mail, 'working'),
    sent: count(mail, 'emailed'),
    failed: count(mail, 'failed'),
    deferred: count(mail, 'email_deferred'),
  };
  return {
    generate,
    email,
    canEmail: canStartEmail(generate),
    message: generate.total ? (generate.uploaded + ' of ' + generate.total + ' uploaded'
      + (canStartEmail(generate) ? '. All ' + generate.total + ' payslips generated.' : '')) : 'No employees in this month.',
    confirmed: canStartEmail(generate) ? 'All ' + generate.total + ' payslips generated' : '',
  };
}

async function companyFor(db) {
  const c = await db.prepare('SELECT * FROM company WHERE id = 1').first();
  return {
    name: c?.name || '', address: c?.address || '', phone: c?.phone || '', email: c?.email || '',
    pan: c?.pan || '', tan: c?.tan || '', gstin: c?.gstin || '', pfCode: c?.pf_code || '', esicCode: c?.esic_code || '',
  };
}

async function ensureFolder(env, folderPath) {
  if (!env.RELAY_URL || !env.RELAY_SECRET) return '';
  try {
    const res = await fetch(env.RELAY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.RELAY_SECRET, action: 'ensureFolder', folderPath }),
    });
    const data = await res.json().catch(() => ({}));
    return data && data.ok && data.folderId ? String(data.folderId) : '';
  } catch {
    return '';
  }
}

async function insertJob(db, { runId, kind, sendEmail, origin, folderId }) {
  const ts = nowIso();
  const jobId = 'JOB-' + Date.now().toString(36) + '-' + Math.random().toString(16).slice(2, 10);
  await db.prepare(`INSERT INTO jobs (
    job_id, run_id, kind, status, token_hash, send_email, limit_n, test_override, shards, with_ytd,
    dispatch_error, token_expires_at, finished_at, folder_id, worker_origin, created_at, updated_at
  ) VALUES (?, ?, ?, 'running', '', ?, NULL, '', 0, 0, '', '', '', ?, ?, ?, ?)`).bind(
    jobId, runId, kind, sendEmail ? 1 : 0, folderId || '', origin || '', ts, ts,
  ).run();
  return jobId;
}

export async function startGenerate(env, ctx, request, runId) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const run = await db.prepare('SELECT * FROM runs WHERE run_id = ?').bind(runId).first();
  if (!run) throw bad(404, 'Run not found.');
  if (run.status !== 'Finalized') throw bad(400, 'Payslips are made only from a finalized month.');
  const lines = await db.prepare('SELECT employee_id FROM run_lines WHERE run_id = ? ORDER BY employee_id').bind(runId).all();
  const existing = await db.prepare(`SELECT employee_id, status, drive_file_id FROM job_items
    WHERE run_id = ? AND kind = 'payslip'`).bind(runId).all();
  const have = {};
  (existing.results || []).forEach((r) => { have[r.employee_id] = r; });
  const folderPath = folderPathFor(runId, run.period);
  const folderId = await ensureFolder(env, folderPath);
  const origin = originOf(request, env);
  const jobId = await insertJob(db, { runId, kind: 'payslip', sendEmail: false, origin, folderId });
  const ts = nowIso();
  const stmts = [];
  let queued = 0;
  for (const line of lines.results || []) {
    const prev = have[line.employee_id];
    const row = {
      exists: !!prev,
      status: prev ? prev.status : '',
      driveFileId: prev ? (prev.drive_file_id || '') : '',
    };
    if (!shouldQueuePdf(row)) continue;
    queued++;
    if (!prev) {
      stmts.push(db.prepare(`INSERT INTO job_items (
        job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at, deferred_until
      ) VALUES (?, ?, ?, 'payslip', 'pending', 0, '', '', ?, ?, '')`).bind(jobId, runId, line.employee_id, ts, ts));
    } else {
      stmts.push(db.prepare(`UPDATE job_items SET job_id = ?, status = 'pending', attempts = 0, last_error = '', updated_at = ?
        WHERE run_id = ? AND employee_id = ? AND kind = 'payslip'`).bind(jobId, ts, runId, line.employee_id));
    }
  }
  try {
    for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
  } catch (err) {
    if (!/UNIQUE/i.test(String(err && err.message || err))) throw err;
  }
  if (!queued) {
    await db.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ? WHERE job_id = ?`).bind(ts, ts, jobId).run();
    const status = await payslipStatus(db, runId);
    return { ok: true, jobId, queued: 0, dispatched: false, status, message: status.confirmed || 'Nothing to upload — every slip in this run already has a Drive file.' };
  }
  const started = await kick(env, ctx, jobId, origin);
  const status = await payslipStatus(db, runId);
  return { ok: true, jobId, queued, started, folderId, status, message: 'Generating ' + queued + ' payslip' + (queued === 1 ? '' : 's') + ' on Cloudflare.' };
}

export async function retryGenerate(env, ctx, request, runId) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ?
    WHERE run_id = ? AND kind = 'payslip' AND status = 'failed'`).bind(ts, runId).run();
  const job = await db.prepare(`SELECT job_id, worker_origin FROM jobs
    WHERE run_id = ? AND kind = 'payslip' ORDER BY created_at DESC LIMIT 1`).bind(runId).first();
  if (!job) return startGenerate(env, ctx, request, runId);
  const origin = originOf(request, env) || job.worker_origin;
  const started = await kick(env, ctx, job.job_id, origin);
  return { ok: true, jobId: job.job_id, started, status: await payslipStatus(db, runId), message: 'Retrying failed payslips.' };
}

export async function startEmail(env, ctx, request, runId) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const status = await payslipStatus(db, runId);
  if (!canStartEmail(status.generate)) {
    throw bad(400, 'Send by email is available only after every payslip has been generated.');
  }
  const mode = (await setting(db, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  const lines = await db.prepare('SELECT employee_id, email FROM run_lines WHERE run_id = ?').bind(runId).all();
  const pdfs = await db.prepare(`SELECT employee_id, drive_file_id, status FROM job_items
    WHERE run_id = ? AND kind = 'payslip'`).bind(runId).all();
  const fileOf = {};
  (pdfs.results || []).forEach((r) => { if (r.drive_file_id) fileOf[r.employee_id] = r.drive_file_id; });
  const existing = await db.prepare(`SELECT employee_id, status, drive_file_id FROM job_items
    WHERE run_id = ? AND kind = 'email'`).bind(runId).all();
  const have = {};
  (existing.results || []).forEach((r) => { have[r.employee_id] = r; });
  const origin = originOf(request, env);
  const jobId = await insertJob(db, { runId, kind: 'email', sendEmail: true, origin, folderId: '' });
  const ts = nowIso();
  const stmts = [];
  let queued = 0;
  for (const line of lines.results || []) {
    const prev = have[line.employee_id];
    const row = {
      exists: !!prev,
      status: prev ? prev.status : '',
      driveFileId: fileOf[line.employee_id] || (prev && prev.drive_file_id) || '',
    };
    if (!shouldQueueEmail(row, status.generate)) continue;
    if (mode === 'production' && !line.email) continue;
    queued++;
    if (!prev) {
      stmts.push(db.prepare(`INSERT INTO job_items (
        job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at, deferred_until
      ) VALUES (?, ?, ?, 'email', 'pending', 0, '', ?, ?, ?, '')`).bind(jobId, runId, line.employee_id, row.driveFileId, ts, ts));
    } else {
      stmts.push(db.prepare(`UPDATE job_items SET job_id = ?, status = 'pending', attempts = 0, last_error = '', drive_file_id = ?, updated_at = ?, deferred_until = ''
        WHERE run_id = ? AND employee_id = ? AND kind = 'email'`).bind(jobId, row.driveFileId, ts, runId, line.employee_id));
    }
  }
  try {
    for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
  } catch (err) {
    if (!/UNIQUE/i.test(String(err && err.message || err))) throw err;
  }
  if (!queued) {
    await db.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ? WHERE job_id = ?`).bind(ts, ts, jobId).run();
    return { ok: true, jobId, queued: 0, status: await payslipStatus(db, runId), message: 'Nothing to send — these slips were already emailed.' };
  }
  const started = await kick(env, ctx, jobId, origin);
  return {
    ok: true, jobId, queued, started, mode,
    message: mode === 'production'
      ? 'Queuing ' + queued + ' email' + (queued === 1 ? '' : 's') + '.'
      : 'Test mode: queuing ' + queued + ' email' + (queued === 1 ? '' : 's') + ' to the test inbox.',
  };
}

export async function retryEmail(env, ctx, request, runId) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const status = await payslipStatus(db, runId);
  if (!canStartEmail(status.generate)) throw bad(400, 'Generation is not complete.');
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ?, deferred_until = ''
    WHERE run_id = ? AND kind = 'email' AND status = 'failed'`).bind(ts, runId).run();
  const job = await db.prepare(`SELECT job_id FROM jobs WHERE run_id = ? AND kind = 'email' ORDER BY created_at DESC LIMIT 1`).bind(runId).first();
  if (!job) return startEmail(env, ctx, request, runId);
  const started = await kick(env, ctx, job.job_id, originOf(request, env));
  return { ok: true, jobId: job.job_id, started, message: 'Retrying failed emails.' };
}

async function kick(env, ctx, jobId, origin) {
  const db = env.DB;
  const pending = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3`).bind(jobId).first();
  const slots = await db.prepare('SELECT inflight FROM pipeline_slots WHERE id = 1').first();
  const room = Math.max(0, RELAY_CONCURRENCY - Number(slots?.inflight || 0));
  const n = Math.min(Number(pending?.n) || 0, room);
  if (!n || !ctx) return 0;
  const token = await pumpHeader(env, jobId);
  const url = origin.replace(/\/$/, '') + '/api/internal/pump';
  ctx.waitUntil(Promise.all(Array.from({ length: n }, () => fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pump-token': token },
    body: JSON.stringify({ jobId }),
  }).catch(() => {}))));
  return n;
}

async function claim(db, jobId) {
  const ts = nowIso();
  return db.prepare(`UPDATE job_items SET status = 'working', attempts = attempts + 1, updated_at = ?
    WHERE id = (
      SELECT id FROM job_items
      WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3
      ORDER BY employee_id LIMIT 1
    ) RETURNING id, employee_id, run_id, kind, attempts, drive_file_id`).bind(ts, jobId).first();
}

async function countStatus(db, jobId, sql) {
  const row = await db.prepare(sql).bind(jobId).first();
  return Number(row?.n) || 0;
}

async function hasMore(db, jobId) {
  return (await countStatus(db, jobId, `SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3`)) > 0;
}

async function stillOpen(db, jobId) {
  return (await countStatus(db, jobId, `SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND (
      status = 'working'
      OR status = 'email_deferred'
      OR (status IN ('pending', 'failed') AND attempts < 3)
    )`)) > 0;
}

async function mark(db, id, status, extra) {
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = ?, last_error = ?, drive_file_id = COALESCE(NULLIF(?, ''), drive_file_id),
    deferred_until = ?, updated_at = ? WHERE id = ? AND status != ?`).bind(
    status, extra.error || '', extra.driveFileId || '', extra.deferredUntil || '', ts, id, status,
  ).run();
}

async function renderOne(env, job, item) {
  const db = env.DB;
  const run = await db.prepare('SELECT * FROM runs WHERE run_id = ?').bind(item.run_id).first();
  const line = await db.prepare('SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?')
    .bind(item.run_id, item.employee_id).first();
  if (!line || !run) {
    await mark(db, item.id, 'failed', { error: 'Employee is not in this month.' });
    return;
  }
  if (!env.PDF_RENDERER) {
    await mark(db, item.id, 'failed', { error: 'PDF_RENDERER service binding is not configured.' });
    return;
  }
  const snap = JSON.parse(line.snapshot || '{}');
  const company = await companyFor(db);
  const slip = buildSlip({
    period: run.period, status: 'Finalized', company,
    employee: {
      employeeId: line.employee_id, name: line.name, designation: line.designation, department: line.department,
      dateOfJoining: line.doj, workLocation: line.location, pan: line.pan, uan: line.uan,
      esicIp: line.esic_ip || '', bankName: line.bank_name, accountNo: line.account_no,
    },
    earnings: snap.earnings || [], deductions: snap.deductions || [], totals: snap.totals || {},
  });
  const rendered = await env.PDF_RENDERER.fetch('https://dream-payroll-pdf/render', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(slip),
  });
  if (!rendered.ok) {
    await mark(db, item.id, 'failed', { error: 'PDF renderer returned ' + rendered.status });
    return;
  }
  const bytes = new Uint8Array(await rendered.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  const fileName = payslipFileName(line.employee_id, line.name, run.run_id);
  const folderPath = folderPathFor(run.run_id, run.period);
  if (!env.RELAY_URL || !env.RELAY_SECRET) {
    await mark(db, item.id, 'failed', { error: 'Relay is not configured.' });
    return;
  }
  const up = await fetch(env.RELAY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      secret: env.RELAY_SECRET,
      action: 'upload',
      items: [{ name: fileName, folderId: job.folder_id || '', folderPath, base64: btoa(binary) }],
    }),
  });
  const data = await up.json().catch(() => ({}));
  const result = (data.results || [])[0] || {};
  if (result.fileId) {
    await mark(db, item.id, 'uploaded', { driveFileId: result.fileId });
    return;
  }
  await mark(db, item.id, 'failed', { error: result.error || 'Upload failed' });
}

async function grant(db, sql, want, roomSql, roomBinds, limit) {
  const n = Math.max(1, Math.min(want, COUNTER_BATCH));
  let res = await db.prepare(sql).bind(n, ...roomBinds, n, limit).run();
  if (res.meta?.changes) return n;
  const row = await db.prepare(roomSql).bind(...roomBinds).first();
  const room = allowance(row?.sent ?? row?.test_sent, limit, n);
  if (room < 1) return 0;
  res = await db.prepare(sql).bind(room, ...roomBinds, room, limit).run();
  return res.meta?.changes ? room : 0;
}

async function takeDaily(db, budget, limit) {
  if ((budget.dailyLeft || 0) > 0) {
    budget.dailyLeft -= 1;
    return true;
  }
  const day = utcDay(nowIso());
  const existing = await db.prepare('SELECT sent FROM email_daily WHERE day = ?').bind(day).first();
  if (!existing) {
    try {
      await db.prepare('INSERT INTO email_daily (day, sent) VALUES (?, 0)').bind(day).run();
    } catch (err) {
      if (!/UNIQUE/i.test(String(err && err.message || err))) throw err;
    }
  }
  const got = await grant(
    db,
    'UPDATE email_daily SET sent = sent + ? WHERE day = ? AND sent + ? <= ?',
    COUNTER_BATCH,
    'SELECT sent FROM email_daily WHERE day = ?',
    [day],
    limit,
  );
  if (!got) return false;
  budget.dailyLeft = got - 1;
  return true;
}

async function takeTest(db, budget, cap) {
  if ((budget.testLeft || 0) > 0) {
    budget.testLeft -= 1;
    return true;
  }
  const got = await grant(
    db,
    'UPDATE email_counter SET test_sent = test_sent + ? WHERE id = 1 AND test_sent + ? <= ?',
    COUNTER_BATCH,
    'SELECT test_sent FROM email_counter WHERE id = 1',
    [],
    cap,
  );
  if (!got) return false;
  budget.testLeft = got - 1;
  return true;
}

async function refundLeftovers(db, budget) {
  if ((budget.dailyLeft || 0) > 0) {
    await db.prepare('UPDATE email_daily SET sent = MAX(0, sent - ?) WHERE day = ? AND sent > 0')
      .bind(budget.dailyLeft, utcDay(nowIso())).run();
    budget.dailyLeft = 0;
  }
  if ((budget.testLeft || 0) > 0) {
    await db.prepare('UPDATE email_counter SET test_sent = MAX(0, test_sent - ?) WHERE id = 1 AND test_sent > 0')
      .bind(budget.testLeft).run();
    budget.testLeft = 0;
  }
}

async function deferOpen(db, jobId, error) {
  await db.prepare(`UPDATE job_items SET status = 'email_deferred',
      attempts = CASE WHEN status = 'working' THEN MAX(0, attempts - 1) ELSE attempts END,
      last_error = ?, deferred_until = ?, updated_at = ?
    WHERE job_id = ? AND status IN ('pending', 'working') AND status != 'email_deferred'`).bind(
    error, nextUtcDay(nowIso()), nowIso(), jobId,
  ).run();
}

async function failOpen(db, jobId, error) {
  await db.prepare(`UPDATE job_items SET status = 'failed', attempts = 3, last_error = ?, updated_at = ?
    WHERE job_id = ? AND status IN ('pending', 'working') AND status != 'failed'`).bind(
    error, nowIso(), jobId,
  ).run();
}

async function sendOne(env, item, budget) {
  const db = env.DB;
  const line = await db.prepare('SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?')
    .bind(item.run_id, item.employee_id).first();
  const run = await db.prepare('SELECT period, run_id FROM runs WHERE run_id = ?').bind(item.run_id).first();
  const mode = (await setting(db, 'EMAIL_MODE', 'test')) === 'production' ? 'production' : 'test';
  const testEmail = env.TEST_EMAIL || TEST_EMAIL_DEFAULT;
  const to = emailRecipient({ mode, testEmail, employeeEmail: line?.email || '' });
  if (!to) {
    await mark(db, item.id, 'failed', { error: 'No email address.' });
    return 'failed';
  }
  const dailyLimit = Number(await setting(db, 'EMAIL_DAILY_LIMIT', '500')) || 500;
  if (mode !== 'production') {
    const cap = Number(await setting(db, 'TEST_EMAIL_CAP', '100'));
    if (!(await takeTest(db, budget, cap))) return 'stop-test';
  }
  if (!(await takeDaily(db, budget, dailyLimit))) {
    if (mode !== 'production' && budget.testLeft != null) budget.testLeft += 1;
    return 'stop-daily';
  }
  const fileName = payslipFileName(item.employee_id, line?.name || item.employee_id, item.run_id);
  let data = {};
  try {
    const res = await fetch(env.RELAY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret: env.RELAY_SECRET,
        action: 'sendFromDrive',
        items: [{
          to,
          subject: 'Salary slip ' + (run?.period || '') + ' — ' + item.employee_id,
          html: '<p>Salary slip for ' + (run?.period || '') + ' is attached.</p>',
          driveFileId: item.drive_file_id,
          filename: fileName,
        }],
      }),
    });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    data = { results: [{ ok: false, error: String(err && err.message || err) }] };
  }
  const result = (data.results || [])[0] || { ok: false, error: 'Email failed' };
  if (result.ok) {
    await mark(db, item.id, 'emailed', { driveFileId: item.drive_file_id });
    return 'sent';
  }
  budget.dailyLeft = (budget.dailyLeft || 0) + 1;
  if (mode !== 'production') budget.testLeft = (budget.testLeft || 0) + 1;
  if (result.deferred || isQuotaError(result.error)) return 'stop-quota';
  await mark(db, item.id, 'failed', { error: result.error || 'Email failed', driveFileId: item.drive_file_id });
  return 'failed';
}

async function processItem(env, job, item, budget) {
  if (item.kind === 'email') return sendOne(env, item, budget);
  await renderOne(env, job, item);
  return 'rendered';
}

export async function pumpRequest(request, env, ctx) {
  await ensurePipelineSchema(env.DB);
  let body = {};
  try { body = await request.json(); } catch { throw bad(400, 'Invalid JSON'); }
  const jobId = String(body.jobId || '');
  const header = request.headers.get('x-pump-token') || '';
  if (!jobId || !safeEqual(header, await pumpHeader(env, jobId))) throw bad(401, 'Pump token is not valid.');
  const job = await env.DB.prepare('SELECT * FROM jobs WHERE job_id = ?').bind(jobId).first();
  if (!job) return Response.json({ ok: true, idle: true });
  if (job.status === 'done' && !(await hasMore(env.DB, jobId))) return Response.json({ ok: true, idle: true });
  const held = body.held === true;
  let owns = held;
  if (!held) {
    owns = await acquire(env.DB);
    if (!owns) return Response.json({ ok: true, busy: true });
  }
  const budget = {
    dailyLeft: body.dailyLeft == null ? null : Number(body.dailyLeft),
    testLeft: body.testLeft == null ? null : Number(body.testLeft),
  };
  let more = false;
  try {
    let stop = false;
    for (let n = 0; n < SLIPS_PER_INVOCATION; n++) {
      const item = await claim(env.DB, jobId);
      if (!item) break;
      try {
        const outcome = await processItem(env, job, item, budget);
        if (outcome === 'stop-test') {
          await failOpen(env.DB, jobId, 'Test email cap reached.');
          stop = true;
        } else if (outcome === 'stop-daily') {
          await deferOpen(env.DB, jobId, 'Daily send limit reached.');
          stop = true;
        } else if (outcome === 'stop-quota') {
          await deferOpen(env.DB, jobId, 'Gmail quota');
          stop = true;
        }
      } catch (err) {
        if (isD1WriteLimit(err)) throw err;
        await mark(env.DB, item.id, 'failed', { error: String(err && err.message || err).slice(0, 300) });
      }
    }
    more = stop ? false : await hasMore(env.DB, jobId);
    if (!more && !(await stillOpen(env.DB, jobId))) {
      const ts = nowIso();
      await env.DB.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ?
        WHERE job_id = ? AND status != 'done'`).bind(ts, ts, jobId).run();
    }
  } finally {
    if (!more) {
      try { await refundLeftovers(env.DB, budget); }
      catch (err) { if (!isD1WriteLimit(err)) throw err; }
      if (owns) {
        try { await release(env.DB); }
        catch (err) { if (!isD1WriteLimit(err)) throw err; }
      }
    }
  }
  if (more && ctx) {
    const origin = job.worker_origin || originOf(null, env);
    const token = await pumpHeader(env, jobId);
    const next = { jobId, held: true };
    if (job.kind === 'email') {
      if (budget.dailyLeft != null) next.dailyLeft = budget.dailyLeft;
      if (budget.testLeft != null) next.testLeft = budget.testLeft;
    }
    ctx.waitUntil(fetch(origin.replace(/\/$/, '') + '/api/internal/pump', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pump-token': token },
      body: JSON.stringify(next),
    }).catch(() => {}));
  }
  return Response.json({ ok: true, more });
}

export async function resumePipelines(env, ctx) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const cutoff = new Date(Date.now() - 120000).toISOString();
  const now = nowIso();
  const day = utcDay(now);
  const counts = await db.prepare(`SELECT
      SUM(CASE WHEN status = 'working' AND updated_at < ? AND attempts < 3 THEN 1 ELSE 0 END) AS stuck_retry,
      SUM(CASE WHEN status = 'working' AND updated_at < ? AND attempts >= 3 THEN 1 ELSE 0 END) AS stuck_exhausted,
      SUM(CASE WHEN status = 'working' AND updated_at >= ? THEN 1 ELSE 0 END) AS fresh_working,
      SUM(CASE WHEN kind = 'email' AND status = 'email_deferred' AND deferred_until != '' AND deferred_until <= ? THEN 1 ELSE 0 END) AS deferred_due,
      SUM(CASE WHEN status IN ('pending', 'failed') AND attempts < 3 THEN 1 ELSE 0 END) AS runnable,
      SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END) AS recent
    FROM job_items`).bind(cutoff, cutoff, cutoff, now, cutoff).first();
  const running = await db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status = 'running'").first();
  const slot = await db.prepare('SELECT inflight FROM pipeline_slots WHERE id = 1').first();
  const daily = await db.prepare('SELECT sent FROM email_daily WHERE day = ?').bind(day).first();
  const runnable = Number(counts?.runnable) || 0;
  const runningN = Number(running?.n) || 0;
  const fresh = Number(counts?.fresh_working) || 0;
  const recent = Number(counts?.recent) || 0;
  let reopenJobs = 0;
  if (runnable > 0) {
    const done = await db.prepare(`SELECT COUNT(*) AS n FROM jobs j WHERE j.status = 'done' AND EXISTS (
        SELECT 1 FROM job_items i WHERE i.job_id = j.job_id AND i.status IN ('pending', 'failed') AND i.attempts < 3
      )`).first();
    reopenJobs = Number(done?.n) || 0;
  }
  let emailedToday = 0;
  if (daily && !recent && !fresh && Number(daily.sent) > 0) {
    const sentRows = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
      WHERE kind = 'email' AND status = 'emailed' AND updated_at >= ?`).bind(day).first();
    emailedToday = Number(sentRows?.n) || 0;
  }
  const actions = new Set(cronActions({
    stuckRetry: Number(counts?.stuck_retry) || 0,
    stuckExhausted: Number(counts?.stuck_exhausted) || 0,
    deferredDue: Number(counts?.deferred_due) || 0,
    reopenJobs,
    running: runningN,
    freshWorking: fresh,
    recent,
    inflight: Number(slot?.inflight) || 0,
    dailySent: Number(daily?.sent) || 0,
    emailedToday,
  }));
  if (!actions.size && !runnable) return { ok: true, started: 0, writes: 0 };
  if (actions.has('reset-stuck')) {
    await db.prepare(`UPDATE job_items SET status = 'pending', updated_at = ?
      WHERE status = 'working' AND updated_at < ? AND attempts < 3 AND status != 'pending'`).bind(now, cutoff).run();
  }
  if (actions.has('fail-stuck')) {
    await db.prepare(`UPDATE job_items SET status = 'failed', last_error = 'Timed out.', updated_at = ?
      WHERE status = 'working' AND updated_at < ? AND attempts >= 3 AND status != 'failed'`).bind(now, cutoff).run();
  }
  if (actions.has('resume-deferred')) {
    await db.prepare(`UPDATE job_items SET status = 'pending', updated_at = ?
      WHERE kind = 'email' AND status = 'email_deferred' AND deferred_until != '' AND deferred_until <= ? AND status != 'pending'`)
      .bind(now, now).run();
  }
  if (actions.has('reopen-jobs')) {
    const due = await db.prepare(`SELECT job_id FROM jobs j WHERE j.status = 'done' AND EXISTS (
        SELECT 1 FROM job_items i WHERE i.job_id = j.job_id AND i.status IN ('pending', 'failed') AND i.attempts < 3
      )`).all();
    for (const row of due.results || []) {
      await db.prepare(`UPDATE jobs SET status = 'running', updated_at = ? WHERE job_id = ? AND status != 'running'`)
        .bind(now, row.job_id).run();
    }
  }
  if (actions.has('clear-inflight')) {
    await db.prepare('UPDATE pipeline_slots SET inflight = 0 WHERE id = 1 AND inflight != 0').run();
  }
  if (actions.has('refund-daily')) {
    await db.prepare('UPDATE email_daily SET sent = ? WHERE day = ? AND sent != ?').bind(emailedToday, day, emailedToday).run();
  }
  const jobs = await db.prepare(`SELECT DISTINCT j.job_id, j.worker_origin FROM jobs j
    JOIN job_items i ON i.job_id = j.job_id
    WHERE j.status = 'running' AND i.status IN ('pending', 'failed') AND i.attempts < 3`).all();
  let started = 0;
  for (const job of jobs.results || []) {
    const origin = job.worker_origin || env.WORKER_PUBLIC_URL || PUBLIC_ORIGIN;
    started += await kick(env, ctx, job.job_id, origin);
  }
  return { ok: true, started, writes: actions.size };
}
