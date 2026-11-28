import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { DbClient, DbQueryResult, DbTx } from './types.js';

/**
 * Real PostgreSQL engine via PGlite for zero-config local execution and tests.
 * Kept strictly out of worker.ts so Cloudflare Workers bundle stays tiny (< 3 MiB).
 */
export async function createPgliteDb(dataDir?: string): Promise<DbClient> {
  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;

  let txChain: Promise<unknown> = Promise.resolve();

  const runQuery = async <T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<DbQueryResult<T>> => {
    const res = await pg.query<T>(sql, params);
    return {
      rows: res.rows,
      rowCount: res.rows.length > 0 ? res.rows.length : (res.affectedRows ?? 0),
    };
  };

  return {
    query: runQuery,
    async withTransaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
      const run = txChain.then(async () => {
        await pg.query('BEGIN');
        try {
          const out = await fn({ query: runQuery });
          await pg.query('COMMIT');
          return out;
        } catch (err) {
          await pg.query('ROLLBACK').catch(() => {});
          throw err;
        }
      });
      txChain = run.catch(() => {});
      return run;
    },
    async close(): Promise<void> {
      await pg.close();
    },
  };
}
