import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SLIPS_PER_INVOCATION, allowance, canStartEmail, chainTransport, emailRecipient, generateMessage,
  isQuotaError, nextUtcDay, shouldQueueEmail, shouldQueuePdf, slotsToStart,
} from './pipeline.js';

const done = { total: 3, uploaded: 3, pending: 0, working: 0, failed: 0 };
const mid = { total: 3, uploaded: 1, pending: 2, working: 0, failed: 0 };

test('one slip per invocation so render stays inside 10 ms CPU', () => {
  assert.equal(SLIPS_PER_INVOCATION, 1);
});

test('the next pump uses the SELF binding and a tick fills every free slot', () => {
  assert.equal(chainTransport(true), 'SELF');
  assert.equal(chainTransport(false), 'missing');
  assert.equal(slotsToStart(478, 0, 22), 22);
  assert.equal(slotsToStart(10, 0, 22), 10);
  assert.equal(slotsToStart(100, 22, 22), 0);
  assert.equal(slotsToStart(100, 5, 22), 17);
});

test('email cannot start until every payslip is uploaded', () => {
  assert.equal(canStartEmail(mid), false);
  assert.equal(canStartEmail({ total: 3, uploaded: 3, pending: 0, working: 1, failed: 0 }), false);
  assert.equal(canStartEmail({ total: 3, uploaded: 2, pending: 0, working: 0, failed: 1 }), false);
  assert.equal(canStartEmail(done), true);
  assert.equal(canStartEmail({ total: 0, uploaded: 0, pending: 0, working: 0, failed: 0 }), false);
  assert.equal(generateMessage(done), 'All 3 payslips generated');
  assert.equal(shouldQueueEmail({ exists: false, driveFileId: 'f', status: '' }, mid), false);
  assert.equal(shouldQueueEmail({ exists: false, driveFileId: '', status: '' }, done), false);
});

test('emails are idempotent per employee and failed ones can be retried', () => {
  assert.equal(shouldQueueEmail({ exists: true, driveFileId: 'f', status: 'emailed' }, done), false);
  assert.equal(shouldQueueEmail({ exists: true, driveFileId: 'f', status: 'pending' }, done), false);
  assert.equal(shouldQueueEmail({ exists: true, driveFileId: 'f', status: 'failed' }, done), true);
  assert.equal(shouldQueueEmail({ exists: false, driveFileId: 'f', status: '' }, done), true);
});

test('generate skips a slip that is already in Drive', () => {
  assert.equal(shouldQueuePdf({ exists: true, status: 'uploaded', driveFileId: 'file_1' }), false);
  assert.equal(shouldQueuePdf({ exists: true, status: 'failed', driveFileId: '' }), true);
  assert.equal(shouldQueuePdf({ exists: false }), true);
  assert.equal(shouldQueuePdf({ exists: true, status: 'working', driveFileId: '' }), false);
});

test('test mode replaces the recipient and the daily cap stops at the limit', () => {
  assert.equal(emailRecipient({ mode: 'test', testEmail: 'office.corporatecentral@gmail.com', employeeEmail: 'a@example.com' }), 'office.corporatecentral@gmail.com');
  assert.equal(emailRecipient({ mode: 'production', testEmail: 'office.corporatecentral@gmail.com', employeeEmail: 'a@example.com' }), 'a@example.com');
  assert.equal(allowance(82, 100, 30), 18);
  assert.equal(allowance(500, 500, 1), 0);
  assert.equal(isQuotaError('User-rate limit exceeded'), true);
  assert.equal(isQuotaError('recipient not allowed'), false);
  assert.equal(nextUtcDay('2026-12-07T10:00:00.000Z'), '2026-12-08T00:00:00.000Z');
});
