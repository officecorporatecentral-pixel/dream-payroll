/** D1 rejects a statement with more than 100 bound parameters. */
export const D1_MAX_VARS = 100;

export const JOB_ITEM_ROW = "(?, ?, ?, ?, 'pending', 0, '', ?, ?, ?, '')";

export const JOB_ITEM_PARAMS = (JOB_ITEM_ROW.match(/\?/g) || []).length;

export function chunkWidth(paramsPerRow, maxVars = D1_MAX_VARS) {
  const params = Math.max(1, Number(paramsPerRow) || 1);
  return Math.max(1, Math.floor(maxVars / params));
}

/**
 * Multi-row INSERT OR IGNORE statements, each with at most `maxVars` binds.
 * Chunk size is floor(maxVars / params per row), which is 14 when a row has 7 binds.
 */
export function jobItemInserts(rows, maxVars = D1_MAX_VARS) {
  const list = rows || [];
  const width = chunkWidth(JOB_ITEM_PARAMS, maxVars);
  const statements = [];
  for (let i = 0; i < list.length; i += width) {
    const chunk = list.slice(i, i + width);
    const binds = [];
    for (const row of chunk) {
      binds.push(row.jobId, row.runId, row.employeeId, row.kind, row.driveFileId || '', row.ts, row.ts);
    }
    if (binds.length > maxVars) {
      throw new Error('D1_ERROR: too many SQL variables');
    }
    statements.push({
      sql: `INSERT OR IGNORE INTO job_items (
        job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at, deferred_until
      ) VALUES ${chunk.map(() => JOB_ITEM_ROW).join(', ')}`,
      binds,
    });
  }
  return statements;
}
