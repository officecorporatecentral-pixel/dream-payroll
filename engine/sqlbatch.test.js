import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D1_MAX_VARS, JOB_ITEM_PARAMS, chunkWidth, jobItemInserts } from './sqlbatch.js';
import { runningJobToReuse } from './pipeline.js';

/** Stand-in for D1. bind() throws the same error the live database returned. */
function mockDb() {
  const applied = [];
  return {
    applied,
    prepare(sql) {
      return {
        bind(...binds) {
          if (binds.length > D1_MAX_VARS) {
            throw new Error('D1_ERROR: too many SQL variables');
          }
          return {
            sql,
            binds,
            async run() {
              applied.push({ sql, binds });
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
    async batch(stmts) {
      for (const stmt of stmts) await stmt.run();
    },
  };
}

function rows(n) {
  return Array.from({ length: n }, (_, i) => ({
    jobId: 'JOB-mxe1ll5z-765b045a',
    runId: 'RUN-2027-06',
    employeeId: 'DRM-' + String(i + 1).padStart(3, '0'),
    kind: 'payslip',
    driveFileId: '',
    ts: '2026-12-08T00:00:00.000Z',
  }));
}

test('each job-item insert stays within 100 bound parameters', async () => {
  assert.equal(JOB_ITEM_PARAMS, 7);
  assert.equal(chunkWidth(JOB_ITEM_PARAMS), Math.floor(D1_MAX_VARS / JOB_ITEM_PARAMS));
  assert.equal(chunkWidth(7), 14);
  const db = mockDb();
  const statements = jobItemInserts(rows(500));
  assert.equal(statements.length, Math.ceil(500 / 14));
  for (const statement of statements) {
    assert.ok(statement.binds.length <= D1_MAX_VARS);
    assert.equal(statement.binds.length % JOB_ITEM_PARAMS, 0);
  }
  assert.equal(statements[0].binds.length, 14 * 7);
  await db.batch(statements.map((s) => db.prepare(s.sql).bind(...s.binds)));
  assert.equal(db.applied.length, statements.length);
  let rejected = false;
  try {
    db.prepare('INSERT INTO t VALUES (?,?,?,?,?,?,?)').bind(...Array(101).fill(1));
  } catch (err) {
    rejected = /too many SQL variables/.test(err.message);
  }
  assert.equal(rejected, true);
});

test('a second click reuses the running job that has no items yet', () => {
  const stuck = { jobId: 'JOB-mxe1ll5z-765b045a', status: 'running' };
  assert.equal(runningJobToReuse([stuck]), 'JOB-mxe1ll5z-765b045a');
  assert.equal(runningJobToReuse([{ jobId: 'JOB-old', status: 'done' }, stuck]), 'JOB-mxe1ll5z-765b045a');
  assert.equal(runningJobToReuse([{ jobId: 'JOB-old', status: 'done' }]), '');
});
