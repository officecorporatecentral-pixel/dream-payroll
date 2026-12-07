/**
 * Local end-to-end against wrangler dev and the mock relay.
 * Does not call Google and does not send email.
 *
 *   WORKER_URL=http://127.0.0.1:8787 RELAY_STATS=http://127.0.0.1:8799/stats \
 *   ADMIN_PASSWORD=... node scripts/e2e.js
 */
import { spawn } from 'node:child_process';

const base = (process.env.WORKER_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const password = process.env.ADMIN_PASSWORD || 'test-admin-password';
let cookie = '';

async function req(path, opts = {}) {
  const res = await fetch(base + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', cookie },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error((data && data.message) || res.status + ' ' + path);
    err.data = data;
    throw err;
  }
  const set = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  else if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
  return data;
}

async function addMany(n) {
  let left = n;
  while (left > 0) {
    const take = Math.min(25, left);
    const res = await req('/api/employees/synthetic', { body: { count: take } });
    left -= res.inserted;
  }
}

async function generate(month, year) {
  const opened = await req('/api/runs', { body: { month, year, days: '', regenerate: true } });
  let pending = opened.pending;
  let last = opened;
  while (pending > 0) {
    last = await req('/api/runs/' + opened.runId + '/compute', { body: {} });
    pending = last.pending;
  }
  return { opened, last };
}

function runShard(jobId, token, shard, shards) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/shard.js'], {
      env: {
        ...process.env,
        WORKER_URL: base,
        JOB_ID: jobId,
        JOB_TOKEN: token,
        SHARD: String(shard),
        SHARDS: String(shards),
        GITHUB_ACTIONS: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(err || out || ('shard ' + shard + ' exit ' + code)));
      else resolve(out.trim());
    });
  });
}

async function counts(jobId) {
  const prog = await req('/api/jobs/' + jobId);
  return prog.runCounts || {};
}

async function main() {
  const health = await fetch(base + '/api/health');
  if (!health.ok) throw new Error('Worker is not up at ' + base);
  await req('/api/login', { body: { username: 'admin', password } });
  const notes = [];

  await addMany(5);
  await req('/api/employees', {
    body: {
      name: 'Future Joiner', designation: 'Trainee', department: 'IT', workLocation: 'Head Office',
      leaveScheme: '1', empStatus: 'Confirmed', dateOfJoining: '2027-06-01', dateOfBirth: '1995-01-15',
      mobile: '9811111111', email: 'future@example.com', pan: 'ZZZZZ9999Z', ctc: 30000,
      pfEligible: false, esicEligible: false, structureCode: 'STD',
    },
  });
  const oct = await generate(10, 2026);
  if (oct.last.totals.employees !== 5) throw new Error('DEF-01 expected 5 in October, got ' + oct.last.totals.employees);
  notes.push('DEF-01 October 2026 excluded the June 2027 joiner. Employees in run: ' + oct.last.totals.employees + ', gross ' + oct.last.totals.gross + '.');

  await req('/api/heads', { body: { series: 'E', headType: 'Miscellaneous', name: 'Diwali Bonus', onPayslip: true } });
  await req('/api/heads', { body: { series: 'D', headType: 'Miscellaneous', name: 'Advance Recovery', onPayslip: true } });
  const detail = await req('/api/runs/' + oct.opened.runId + '?page=1');
  const target = detail.lines[0];
  await req('/api/runs/' + oct.opened.runId + '/lines', {
    method: 'PUT',
    body: { lines: [{ employeeId: target.employeeId, payableDays: 0, hold: 500, extras: [{ code: 'E4', amount: 5000 }, { code: 'D4', amount: 500 }] }] },
  });
  const afterZero = await req('/api/runs/' + oct.opened.runId + '?page=1');
  const zeroed = afterZero.lines.find((l) => l.employeeId === target.employeeId);
  if (zeroed.gross !== 0 || zeroed.netPayable !== 0) throw new Error('DEF-02 gross ' + zeroed.gross + ' net ' + zeroed.netPayable);
  if (zeroed.errors && /negative/i.test(zeroed.errors)) throw new Error('DEF-02 negative net: ' + zeroed.errors);
  notes.push('DEF-02 ' + target.employeeId + ' at 0 payable days: gross 0, net 0, bonus not paid.');

  await req('/api/runs/' + oct.opened.runId + '/finalize', { body: {} });
  const listBefore = (await req('/api/runs')).runs.find((r) => r.runId === oct.opened.runId);
  await req('/api/runs/' + oct.opened.runId + '/reopen', { body: { phrase: 'REOPEN' } });
  const other = afterZero.lines.find((l) => l.employeeId !== target.employeeId);
  await req('/api/runs/' + oct.opened.runId + '/lines', {
    method: 'PUT',
    body: { lines: [{ employeeId: other.employeeId, payableDays: 15, hold: 0 }] },
  });
  const listAfter = (await req('/api/runs')).runs.find((r) => r.runId === oct.opened.runId);
  const detailAfter = await req('/api/runs/' + oct.opened.runId + '?page=1');
  if (listAfter.gross !== detailAfter.run.gross) throw new Error('DEF-04 list ' + listAfter.gross + ' detail ' + detailAfter.run.gross);
  notes.push('DEF-04 after reopen and recalc, list gross ' + listAfter.gross + ' equals detail gross ' + detailAfter.run.gross + ' (was ' + listBefore.gross + ' when frozen).');

  const slip = await req('/api/runs/' + oct.opened.runId + '/slip/' + other.employeeId);
  if (slip.slip.period !== 'October 2026') throw new Error('DEF-03 period ' + slip.slip.period);
  if (!Object.prototype.hasOwnProperty.call(slip.slip.employee, 'esicIp')) throw new Error('DEF-16 missing esicIp');
  notes.push('DEF-03 slip title "' + slip.slip.title + '". DEF-16 ESIC IP is present ("' + slip.slip.employee.esicIp + '").');
  const exact = await req('/api/employees?q=DRM-001');
  if (exact.items.length !== 1 || exact.items[0].employeeId !== 'DRM-001') throw new Error('DEF-18 search returned ' + exact.items.length);
  notes.push('DEF-18 search DRM-001 returned ' + exact.items.length + ' employee.');

  await req('/api/runs/' + oct.opened.runId + '/finalize', { body: {} });
  await req('/api/settings/email', { method: 'PUT', body: { cap: 2, mode: 'test', phrase: '' } });
  const small = await req('/api/runs/' + oct.opened.runId + '/jobs', {
    body: { sendEmail: true, shards: 1, dispatch: false, limit: 5 },
  });
  const capOut = await runShard(small.jobId, small.runnerToken, 0, 1);
  const capCounts = await counts(small.jobId);
  notes.push('Cap test (cap 2): ' + JSON.stringify(capCounts) + '. Shard said: ' + capOut);
  if ((capCounts.emailed || 0) !== 2) throw new Error('expected 2 emailed under the cap, got ' + JSON.stringify(capCounts));
  if ((capCounts.email_deferred || 0) < 1) throw new Error('expected deferred items, got ' + JSON.stringify(capCounts));

  await req('/api/settings/email', { method: 'PUT', body: { cap: 100000, mode: 'test', phrase: '' } });
  const resumed = await runShard(small.jobId, small.runnerToken, 0, 1);
  const capCounts2 = await counts(small.jobId);
  notes.push('After raising the cap, resume: ' + JSON.stringify(capCounts2) + '. ' + resumed);
  if ((capCounts2.emailed || 0) < 5) throw new Error('resume did not email the rest: ' + JSON.stringify(capCounts2));

  const sizes = [
    { add: 15, month: 11, year: 2026, expect: 20 },
    { add: 80, month: 12, year: 2026, expect: 100 },
    { add: 400, month: 1, year: 2027, expect: 500 },
  ];
  const runs = [];
  for (const step of sizes) {
    const t = Date.now();
    await addMany(step.add);
    const gen = await generate(step.month, step.year);
    if (gen.last.totals.employees !== step.expect) {
      throw new Error(step.year + '-' + step.month + ' expected ' + step.expect + ' got ' + gen.last.totals.employees);
    }
    await req('/api/runs/' + gen.opened.runId + '/finalize', { body: {} });
    notes.push('Finalized ' + gen.opened.period + ' with ' + gen.last.totals.employees + ' employees, gross ' + gen.last.totals.gross + ' in ' + (Date.now() - t) + ' ms (including inserts).');
    runs.push(gen);
  }

  const big = runs[2];
  const job = await req('/api/runs/' + big.opened.runId + '/jobs', {
    body: { sendEmail: true, shards: 4, dispatch: false },
  });
  const started = Date.now();
  const logs = await Promise.all([0, 1, 2, 3].map((s) => runShard(job.jobId, job.runnerToken, s, 4)));
  const elapsed = Date.now() - started;
  const prog = await req('/api/jobs/' + job.jobId);
  const again = Date.now();
  await Promise.all([0, 1, 2, 3].map((s) => runShard(job.jobId, job.runnerToken, s, 4)));
  const rerunMs = Date.now() - again;
  const finalCounts = await counts(job.jobId);
  let renderMs = 0; let renderCount = 0; let uploadMs = 0; let uploadCount = 0; let emailMs = 0; let emailCount = 0;
  (prog.metrics || []).forEach((m) => {
    renderMs += m.renderMs || 0; renderCount += m.renderCount || 0;
    uploadMs += m.uploadMs || 0; uploadCount += m.uploadCount || 0;
    emailMs += m.emailMs || 0; emailCount += m.emailCount || 0;
  });
  console.log(JSON.stringify({
    notes, elapsed, rerunMs, finalCounts, logs,
    renderMs, renderCount, uploadMs, uploadCount, emailMs, emailCount,
    msPerSlip: renderCount ? Math.round(renderMs / renderCount) : null,
    metrics: prog.metrics,
  }, null, 2));
  if ((finalCounts.emailed || 0) < 500) throw new Error('500 job emailed ' + (finalCounts.emailed || 0));
  if (rerunMs > 20000) notes.push('Second pass took ' + rerunMs + ' ms (should be a short no-op).');
}

main().catch((err) => {
  console.error(err.stack || err.message);
  if (err.data) console.error(JSON.stringify(err.data).slice(0, 800));
  process.exit(1);
});
