/**
 * Decisions the payslip runner and the job API share:
 * when to stop a shard, when a failed send gives a test-cap slot back,
 * and when a job token may still be used.
 */

export const JOB_TOKEN_TTL_MS = 30 * 60 * 1000;
export const MAX_ITEM_ATTEMPTS = 3;

export function tokenExpiresAt(fromIso) {
  const start = Date.parse(fromIso);
  const base = Number.isNaN(start) ? Date.now() : start;
  return new Date(base + JOB_TOKEN_TTL_MS).toISOString();
}

/**
 * A job token works for one run only: while the job is still open and inside
 * its expiry. A finished job clears the hash, so the value stored on the
 * GitHub Actions run cannot be replayed.
 */
export function jobAccess(job, now) {
  if (!job) return { ok: false, reason: 'missing' };
  if (!job.token_hash) return { ok: false, reason: 'invalidated' };
  if (job.status === 'done' || job.finished_at) return { ok: false, reason: 'finished' };
  if (job.token_expires_at && job.token_expires_at <= now) return { ok: false, reason: 'expired' };
  return { ok: true };
}

/** Relay URL and secret are returned only for an active job. */
export function relaySecretAllowed(job, now) {
  return jobAccess(job, now).ok;
}

/** Failed items are retried a few times, then left failed. */
export function attemptsExhausted(item, max = MAX_ITEM_ATTEMPTS) {
  if (!item || item.status !== 'failed') return false;
  return Number(item.attempts) >= max;
}

/**
 * Stop the shard when this page did not move any item forward.
 * Otherwise a row that fails on every fetch is requested until the job times out.
 * `outcomes` is the status string written for each item on the page.
 */
export function shouldStopAfterPage(outcomes) {
  if (!outcomes || !outcomes.length) return true;
  return outcomes.every((o) => (typeof o === 'string' ? o : o && o.status) === 'failed');
}

/**
 * Whether an existing slip row should be handed to a new job.
 * An upload-only job does not touch a row that already has a Drive file.
 * A row that was already emailed stays put unless the month was finalized again.
 */
export function shouldQueueItem(row, { sendEmail } = {}) {
  if (!row || !row.exists) return true;
  if (row.status === 'emailed' && !row.stale) return false;
  if (!sendEmail && row.driveFileId) return false;
  return true;
}

export function planJobQueue(rows, { sendEmail } = {}) {
  const queued = [];
  const skipped = [];
  for (const row of rows || []) {
    if (shouldQueueItem(row, { sendEmail })) queued.push(row);
    else skipped.push(row);
  }
  const dispatch = queued.length > 0;
  let message = '';
  if (!dispatch) {
    message = sendEmail
      ? 'Nothing to do — slips were already emailed.'
      : 'Nothing to upload — every slip in this run already has a Drive file.';
  }
  return { queued, skipped, dispatch, message };
}

/** A shard with an empty work page is success, not a failed Actions job. */
export function shardExitCode({ itemCount, error }) {
  if (!itemCount) return 0;
  if (error && /not active/i.test(String(error))) return 0;
  if (error) return 1;
  return 0;
}

/** Admin session or a live job token. Either one may read job items. */
export function jobItemsAuth({ hasSession, jobTokenActive }) {
  if (hasSession || jobTokenActive) return { ok: true };
  return { ok: false, status: 401, message: 'Sign in or provide the job token.' };
}

/** A failed or deferred send gives its reserved test-cap slot back. */
export function capReleaseCount(results) {
  let deferred = 0;
  let failed = 0;
  for (const r of results || []) {
    if (r && r.ok) continue;
    if (r && r.deferred) deferred++;
    else failed++;
  }
  return { deferred, failed, release: deferred + failed };
}
