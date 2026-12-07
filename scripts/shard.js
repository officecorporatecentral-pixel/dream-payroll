/**
 * One payslip shard. Fetches work from the Worker, renders PDFs, asks the
 * relay to upload and email, then reports status. Safe to re-run.
 *
 *   WORKER_URL JOB_ID JOB_TOKEN SHARD SHARDS
 */
import { renderPayslipPdf, pdfToBase64 } from '../pdf/slip.js';
import { capReleaseCount, shardExitCode, shouldStopAfterPage } from '../engine/runner.js';

const base = String(process.env.WORKER_URL || '').replace(/\/$/, '');
const jobId = process.env.JOB_ID;
const token = process.env.JOB_TOKEN || '';
const shard = Number(process.env.SHARD || 0);
const shards = Number(process.env.SHARDS || 1);
// 40 PDFs per doPost is well under Apps Script's 6-minute cap (~1–2 s each).
const uploadBatch = Math.max(1, Math.min(50, Number(process.env.UPLOAD_BATCH || 40) || 40));
const pageSize = String(Math.max(uploadBatch, 25));

if (!base || !jobId || !token) {
  console.error('WORKER_URL, JOB_ID and JOB_TOKEN are required.');
  process.exit(1);
}

function mask(value) {
  if (!value) return;
  if (process.env.GITHUB_ACTIONS) console.log('::add-mask::' + value);
}

mask(token);

async function api(path, body) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.message || res.status) + ' ' + path);
  return data;
}

async function relay(url, secret, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ secret }, body)),
  });
  const data = await res.json().catch(() => ({}));
  if (data && data.ok === false && data.error === 'unauthorized') throw new Error('Relay rejected the secret.');
  if (!res.ok && !data.results) throw new Error('Relay HTTP ' + res.status);
  return data;
}

function chunks(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

const stats = { renderMs: 0, renderCount: 0, uploadMs: 0, uploadCount: 0, emailMs: 0, emailCount: 0, deferred: 0, failed: 0 };

async function main() {
  const t0 = Date.now();
  const relayCfg = await api('/api/jobs/' + jobId + '/relay');
  mask(relayCfg.relaySecret);
  if (relayCfg.relayUrl) mask(relayCfg.relayUrl);
  await api('/api/jobs/' + jobId + '/logs', { shard, messages: ['Shard ' + shard + ' of ' + shards + ' started.'] });

  let skipDeferred = false;
  let sawWork = false;
  for (;;) {
    const page = await api('/api/jobs/' + jobId + '/shard?shard=' + shard + '&shards=' + shards + '&limit=' + pageSize + '&skipDeferred=' + (skipDeferred ? '1' : '0'));
    if (!page.items || !page.items.length) break;
    sawWork = true;
    const outcomes = [];
    const rendered = new Map();
    const renderStart = Date.now();
    for (const item of page.items) {
      if (item.action === 'email' && item.driveFileId) continue;
      if (!item.slip) throw new Error('Missing slip for ' + item.employeeId);
      const pdf = await renderPayslipPdf(item.slip);
      rendered.set(item.employeeId, pdf);
      stats.renderCount++;
    }
    stats.renderMs += Date.now() - renderStart;
    if (rendered.size) {
      await api('/api/jobs/' + jobId + '/items', {
        items: [...rendered.keys()].map((employeeId) => ({ employeeId, status: 'pdf_done' })),
      });
    }

    const toUpload = page.items.filter((item) => rendered.has(item.employeeId));
    const uploadStart = Date.now();
    for (const group of chunks(toUpload, uploadBatch)) {
      if (!relayCfg.relayUrl || !relayCfg.relaySecret) {
        await api('/api/jobs/' + jobId + '/items', {
          items: group.map((item) => ({ employeeId: item.employeeId, status: 'failed', lastError: 'Relay is not configured.' })),
        });
        stats.failed += group.length;
        group.forEach(() => outcomes.push('failed'));
        continue;
      }
      const payload = group.map((item) => ({
        name: item.fileName,
        folderId: item.folderId || page.folderId || '',
        folderPath: item.folderPath,
        base64: pdfToBase64(rendered.get(item.employeeId)),
      }));
      const up = await relay(relayCfg.relayUrl, relayCfg.relaySecret, { action: 'upload', items: payload });
      const results = up.results || [];
      const reported = group.map((item, i) => {
        const r = results[i] || {};
        if (r.fileId) {
          stats.uploadCount++;
          item.driveFileId = r.fileId;
          outcomes.push('uploaded');
          return { employeeId: item.employeeId, status: 'uploaded', driveFileId: r.fileId };
        }
        stats.failed++;
        outcomes.push('failed');
        return { employeeId: item.employeeId, status: 'failed', lastError: r.error || 'Upload failed' };
      });
      await api('/api/jobs/' + jobId + '/items', { items: reported });
    }
    stats.uploadMs += Date.now() - uploadStart;

    const mailItems = page.items.filter((item) => page.sendEmail && item.driveFileId && item.action !== 'upload');
    if (page.sendEmail && mailItems.length) {
      const reserved = await api('/api/jobs/' + jobId + '/reserve-emails', { count: mailItems.length });
      const allowed = mailItems.slice(0, reserved.allowed || 0);
      const overCap = mailItems.slice(allowed.length);
      if (overCap.length) {
        skipDeferred = true;
        overCap.forEach(() => outcomes.push('email_deferred'));
        await api('/api/jobs/' + jobId + '/items', {
          items: overCap.map((item) => ({ employeeId: item.employeeId, status: 'email_deferred', driveFileId: item.driveFileId, lastError: 'Test email cap reached.' })),
        });
        stats.deferred += overCap.length;
      }
      const emailStart = Date.now();
      if (allowed.length && relayCfg.relayUrl) {
        for (const group of chunks(allowed, 20)) {
          const up = await relay(relayCfg.relayUrl, relayCfg.relaySecret, {
            action: 'email',
            items: group.map((item) => ({
              to: item.emailTo,
              subject: item.subject,
              html: '<p>Salary slip for ' + (page.period || '') + ' is attached.</p>',
              driveFileId: item.driveFileId,
              filename: item.fileName,
            })),
          });
          const results = up.results || [];
          const reported = [];
          group.forEach((item, i) => {
            const r = results[i] || {};
            if (r.ok) {
              stats.emailCount++;
              outcomes.push('emailed');
              reported.push({ employeeId: item.employeeId, status: 'emailed', driveFileId: item.driveFileId });
            } else if (r.deferred) {
              stats.deferred++;
              outcomes.push('email_deferred');
              reported.push({ employeeId: item.employeeId, status: 'email_deferred', driveFileId: item.driveFileId, lastError: 'Mail quota exhausted.' });
            } else {
              stats.failed++;
              outcomes.push('failed');
              reported.push({ employeeId: item.employeeId, status: 'failed', driveFileId: item.driveFileId, lastError: r.error || 'Email failed' });
            }
          });
          const release = capReleaseCount(results).release;
          if (release) await api('/api/jobs/' + jobId + '/release-emails', { count: release });
          await api('/api/jobs/' + jobId + '/items', { items: reported });
          if (up.quota === 0) break;
        }
      }
      stats.emailMs += Date.now() - emailStart;
    } else if (!page.sendEmail) {
      // Upload-only items are already marked uploaded.
    }
    if (shouldStopAfterPage(outcomes)) break;
  }

  const total = Date.now() - t0;
  const per = stats.renderCount ? Math.round(stats.renderMs / stats.renderCount) : 0;
  const line = sawWork
    ? 'Shard ' + shard + ' done in ' + total + ' ms. Render ' + stats.renderCount + ' slips in ' + stats.renderMs + ' ms (' + per + ' ms/slip). Upload ' + stats.uploadCount + ' in ' + stats.uploadMs + ' ms. Email ' + stats.emailCount + ' in ' + stats.emailMs + ' ms. Deferred ' + stats.deferred + ', failed ' + stats.failed + '.'
    : 'Shard ' + shard + ' has no work.';
  console.log(line);
  try {
    if (sawWork && (stats.renderCount || stats.uploadCount || stats.emailCount || stats.deferred || stats.failed)) {
      await api('/api/jobs/' + jobId + '/metrics', Object.assign({ shard }, stats));
    }
    await api('/api/jobs/' + jobId + '/logs', { shard, messages: [line] });
    await api('/api/jobs/' + jobId + '/finish', {});
  } catch (err) {
    if (shardExitCode({ itemCount: sawWork ? 1 : 0, error: err && err.message }) !== 0) throw err;
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exit(1);
});
