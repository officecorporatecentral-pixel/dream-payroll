import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JOB_TOKEN_TTL_MS, MAX_ITEM_ATTEMPTS, attemptsExhausted, capReleaseCount,
  jobAccess, jobItemsAuth, planJobQueue, relaySecretAllowed, shardExitCode,
  shouldStopAfterPage, tokenExpiresAt,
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

test('upload-only jobs skip slips that already have a Drive file', () => {
  const rows = [
    { id: 'A', exists: true, status: 'uploaded', driveFileId: 'file_a', stale: false },
    { id: 'B', exists: true, status: 'pending', driveFileId: 'file_b', stale: false },
    { id: 'C', exists: true, status: 'failed', driveFileId: '', stale: false },
    { id: 'D', exists: false, status: '', driveFileId: '', stale: false },
  ];
  const uploadOnly = planJobQueue(rows, { sendEmail: false });
  assert.deepEqual(uploadOnly.queued.map((r) => r.id), ['C', 'D']);
  assert.equal(uploadOnly.dispatch, true);
  const allFiled = planJobQueue(rows.slice(0, 2), { sendEmail: false });
  assert.equal(allFiled.dispatch, false);
  assert.equal(allFiled.queued.length, 0);
  assert.match(allFiled.message, /already has a Drive file/);
  const withEmail = planJobQueue(rows.slice(0, 2), { sendEmail: true });
  assert.deepEqual(withEmail.queued.map((r) => r.id), ['A', 'B']);
  const alreadySent = planJobQueue(
    [{ id: 'E', exists: true, status: 'emailed', driveFileId: 'file_e', stale: false }],
    { sendEmail: true },
  );
  assert.equal(alreadySent.dispatch, false);
  assert.match(alreadySent.message, /already emailed/);
});

test('a shard with no work exits 0', () => {
  assert.equal(shardExitCode({ itemCount: 0 }), 0);
  assert.equal(shardExitCode({ itemCount: 0, error: 'Job token is not active.' }), 0);
  assert.equal(shardExitCode({ itemCount: 4, error: 'Relay HTTP 500' }), 1);
  assert.equal(shardExitCode({ itemCount: 4 }), 0);
});

test('job items can be read with a session or a live job token', () => {
  assert.equal(jobItemsAuth({ hasSession: true, jobTokenActive: false }).ok, true);
  assert.equal(jobItemsAuth({ hasSession: false, jobTokenActive: true }).ok, true);
  const denied = jobItemsAuth({ hasSession: false, jobTokenActive: false });
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 401);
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
