/**
 * Pure decisions for the in-Worker payslip pipeline.
 * One rendered slip per invocation: warm renders are usually under 10 ms,
 * but the slow tail is not, so a batch of 2–3 would exceed the free-plan CPU cap.
 */

export const RELAY_CONCURRENCY = 22;

/** How many new pumps to start. Fills every free slot, not one chain. */
export function slotsToStart(pending, inflight, cap = RELAY_CONCURRENCY) {
  const room = Math.max(0, Number(cap) - Math.max(0, Number(inflight) || 0));
  return Math.min(Math.max(0, Number(pending) || 0), room);
}

/**
 * The next pump must be a service-binding call. A fetch of this Worker's own
 * workers.dev URL is blocked as a same-worker subrequest, so the chain dies
 * after one slip.
 */
export function chainTransport(hasSelfBinding) {
  return hasSelfBinding ? 'SELF' : 'missing';
}

/** Newest running job for this run, so a failed insert can be finished without a second job row. */
export function runningJobToReuse(jobs) {
  for (const job of jobs || []) {
    if (job && job.status === 'running' && job.jobId) return job.jobId;
  }
  return '';
}
export const SLIPS_PER_INVOCATION = 1;
export const MAX_SLIP_ATTEMPTS = 3;
export const DEFAULT_DAILY_EMAIL_LIMIT = 500;

export function canStartEmail(generate) {
  const g = generate || {};
  return g.total > 0
    && g.uploaded === g.total
    && !g.pending
    && !g.working
    && !g.failed;
}

export function generateMessage(generate) {
  const g = generate || {};
  if (canStartEmail(g)) return 'All ' + g.total + ' payslips generated';
  return (g.uploaded || 0) + ' of ' + (g.total || 0) + ' uploaded';
}

/** Upload-only rows that already have a Drive file are not queued again. */
export function shouldQueuePdf(row) {
  if (!row || !row.exists) return true;
  if (row.driveFileId && (row.status === 'uploaded' || row.status === 'emailed')) return false;
  if (row.status === 'working') return false;
  return true;
}

/**
 * An email is queued only when generation is finished and this employee
 * has not already been sent a slip for the run.
 */
export function shouldQueueEmail(row, generate) {
  if (!canStartEmail(generate)) return false;
  if (!row || !row.driveFileId) return false;
  if (!row.exists) return true;
  if (row.status === 'emailed' || row.status === 'sent') return false;
  if (row.status === 'pending' || row.status === 'working') return false;
  return row.status === 'failed' || row.status === 'email_deferred' || row.status === 'deferred';
}

export function emailRecipient({ mode, testEmail, employeeEmail }) {
  if (mode === 'production') return employeeEmail || '';
  return testEmail || '';
}

export function allowance(sent, limit, requested) {
  const room = Math.max(0, Number(limit) - Number(sent || 0));
  return Math.min(Math.max(0, Number(requested) || 0), room);
}

export function isQuotaError(message) {
  return /quota|rate|limit|too many|user-rate|429|daily/i.test(String(message || ''));
}

/** Next 00:00 UTC, when a deferred Gmail send may resume. */
export function nextUtcDay(nowIso) {
  const d = new Date(nowIso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
}

export function utcDay(nowIso) {
  const d = new Date(nowIso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
