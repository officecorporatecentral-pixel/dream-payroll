import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WRITE_LIMIT_MESSAGE, cronActions, estimateMonthWrites, estimatePayslipStep, isD1WriteLimit, shouldWriteSetting,
} from './d1budget.js';

test('settings and the admin hash are written only when the value changes', () => {
  assert.equal(shouldWriteSetting(null, 'abc'), true);
  assert.equal(shouldWriteSetting(undefined, 'abc'), true);
  assert.equal(shouldWriteSetting('abc', 'abc'), false);
  assert.equal(shouldWriteSetting('old', 'new'), true);
});

test('the free-plan write limit becomes a clear message and an idle cron writes nothing', () => {
  const cloudflare = "D1_ERROR: Your account has exceeded D1's free tier daily row write limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue.";
  assert.equal(isD1WriteLimit(cloudflare), true);
  assert.equal(isD1WriteLimit(new Error(cloudflare)), true);
  assert.equal(isD1WriteLimit('Sign-in failed.'), false);
  assert.equal(WRITE_LIMIT_MESSAGE, 'Free database daily write limit reached; resets 05:30 IST');
  assert.deepEqual(cronActions({
    stuckRetry: 0, stuckExhausted: 0, deferredDue: 0, reopenJobs: 0,
    running: 0, freshWorking: 0, inflight: 0, dailySent: 0, emailedToday: 0,
  }), []);
  assert.deepEqual(cronActions({ stuckRetry: 2, inflight: 3, running: 1, freshWorking: 1, hot: 1, dailySent: 10, emailedToday: 4 }), ['reset-stuck']);
  assert.ok(!cronActions({ inflight: 22, hot: 3, freshWorking: 0 }).includes('reconcile-inflight'));
  assert.ok(cronActions({ inflight: 22, freshWorking: 0, hot: 0 }).includes('reconcile-inflight'));
  assert.ok(cronActions({ deferredDue: 1 }).includes('resume-deferred'));
});

test('one 500-employee month stays well under the 100,000 row write cap', () => {
  const est = estimateMonthWrites(500, 22);
  assert.equal(est.rows, 8160);
  assert.equal(est.withJobIndexes, 9160);
  assert.ok(est.withJobIndexes < 100000);
  const slips = estimatePayslipStep(500, 22);
  assert.equal(slips.rows, 1546);
  assert.equal(slips.withUniqueIndex, 2046);
});
