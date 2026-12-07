import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JOB_TOKEN_TTL_MS, MAX_ITEM_ATTEMPTS, attemptsExhausted, capReleaseCount,
  jobAccess, relaySecretAllowed, shouldStopAfterPage, tokenExpiresAt,
} from './runner.js';

test('a page that fails again stops the shard', () => {
  assert.equal(shouldStopAfterPage(['failed', 'failed']), true);
  assert.equal(shouldStopAfterPage([{ status: 'failed' }]), true);
  assert.equal(shouldStopAfterPage([]), true);
  assert.equal(shouldStopAfterPage(['uploaded', 'failed']), false);
  assert.equal(shouldStopAfterPage(['emailed']), false);
  assert.equal(shouldStopAfterPage(['email_deferred']), false);
});

test('failed items are dropped after 3 attempts', () => {
  assert.equal(attemptsExhausted({ status: 'failed', attempts: 2 }), false);
  assert.equal(attemptsExhausted({ status: 'failed', attempts: MAX_ITEM_ATTEMPTS }), true);
  assert.equal(attemptsExhausted({ status: 'failed', attempts: 4 }), true);
  assert.equal(attemptsExhausted({ status: 'uploaded', attempts: 5 }), false);
  assert.equal(attemptsExhausted(null), false);
});

test('a hard email failure releases the reserved test-cap slot', () => {
  const tally = capReleaseCount([
    { ok: true },
    { ok: false, deferred: true, error: 'quota' },
    { ok: false, error: 'Invalid recipient' },
    { ok: false, error: 'smtp down' },
  ]);
  assert.equal(tally.deferred, 1);
  assert.equal(tally.failed, 2);
  assert.equal(tally.release, 3);
  assert.equal(capReleaseCount([{ ok: true }, { ok: true }]).release, 0);
});

test('job token expires in 30 minutes and dies when the job finishes', () => {
  const created = '2026-12-07T07:00:00.000Z';
  const exp = tokenExpiresAt(created);
  assert.equal(Date.parse(exp) - Date.parse(created), JOB_TOKEN_TTL_MS);
  const active = { token_hash: 'abc', status: 'running', token_expires_at: exp, finished_at: '' };
  assert.equal(jobAccess(active, '2026-12-07T07:20:00.000Z').ok, true);
  assert.equal(relaySecretAllowed(active, '2026-12-07T07:20:00.000Z'), true);
  assert.equal(jobAccess(active, exp).reason, 'expired');
  assert.equal(relaySecretAllowed(active, '2026-12-07T08:00:00.000Z'), false);
  const finished = { ...active, status: 'done', finished_at: '2026-12-07T07:10:00.000Z', token_hash: '' };
  assert.equal(jobAccess(finished, '2026-12-07T07:11:00.000Z').reason, 'invalidated');
  assert.equal(relaySecretAllowed({ ...active, status: 'done', finished_at: '2026-12-07T07:10:00.000Z' }, '2026-12-07T07:11:00.000Z'), false);
});
