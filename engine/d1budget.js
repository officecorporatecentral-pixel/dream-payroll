/**
 * D1 free plan: 100,000 rows written per day, reset 00:00 UTC (05:30 IST).
 * A row write is an inserted, updated, or deleted row. An UPDATE that matches
 * nothing writes nothing. Indexes on a changed column add another written row.
 */

export const WRITE_LIMIT_MESSAGE = 'Free database daily write limit reached; resets 05:30 IST';
export const COUNTER_BATCH = 10;

export function isD1WriteLimit(err) {
  const msg = String(err && err.message != null ? err.message : err || '');
  return /daily row write limit/i.test(msg);
}

/** Missing key (null/undefined) must be inserted. An equal value must not. */
export function shouldWriteSetting(current, next) {
  if (current == null) return true;
  return String(current) !== String(next);
}

/**
 * Which cron statements are allowed to run. An idle minute (nothing stuck,
 * nothing due, slot counter already 0, no leftover reservation) is empty,
 * so 1,440 crons do not write.
 */
export function cronActions(s) {
  const actions = [];
  if ((s.stuckRetry || 0) > 0) actions.push('reset-stuck');
  if ((s.stuckExhausted || 0) > 0) actions.push('fail-stuck');
  if ((s.deferredDue || 0) > 0) actions.push('resume-deferred');
  if ((s.reopenJobs || 0) > 0) actions.push('reopen-jobs');
  const alive = (s.recent || 0) > 0 || (s.freshWorking || 0) > 0;
  if (!alive && (s.inflight || 0) > 0) actions.push('clear-inflight');
  if (!alive && (s.dailySent || 0) > (s.emailedToday || 0)) actions.push('refund-daily');
  return actions;
}

/**
 * Happy-path table rows for one new month of `n` employees:
 * generate (1 run + n lines + 8 register rows), finalize (1 + n),
 * PDF job (insert, n items, claim + uploaded, one slot acquire/release per chain),
 * email job (same, plus a quota counter reserved in batches of COUNTER_BATCH).
 * Does not include index rows. `withJobIndexes` adds the job_items unique index
 * on insert and the (job_id, status) index on every insert and status change.
 */
export function estimateMonthWrites(n = 500, chains = 22) {
  const employees = Math.max(0, Number(n) || 0);
  const lanes = Math.min(Math.max(1, chains), Math.max(1, employees));
  const registerLines = 8;
  const generate = employees === 0 ? 0 : 1 + employees + employees * registerLines;
  const finalize = employees === 0 ? 0 : 1 + employees;
  const perChain = employees === 0 ? 0 : Math.ceil(employees / lanes);
  const quotaPerChain = perChain === 0 ? 0 : Math.ceil(perChain / COUNTER_BATCH);
  const usedChains = employees === 0 ? 0 : lanes;
  const slips = employees === 0 ? 0 : 2 + employees + employees * 2 + usedChains * 2;
  const emails = employees === 0 ? 0 : 2 + employees + employees * 2 + usedChains * 2 + usedChains * quotaPerChain;
  const rows = generate + finalize + slips + emails;
  const jobIndexRows = employees * 8;
  return {
    rows,
    withJobIndexes: rows + jobIndexRows,
    generate,
    finalize,
    slips,
    emails,
    chains: usedChains,
    quotaPerChain,
  };
}
