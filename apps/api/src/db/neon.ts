import { Client, neon, neonConfig } from '@neondatabase/serverless';
import type { DbClient, DbQueryResult, DbTx } from './types.js';

if (typeof globalThis.WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

export function createNeonDb(databaseUrl: string): DbClient {
  const sqlClient = neon(databaseUrl, { fullResults: true });

  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<DbQueryResult<T>> {
      const res = (await sqlClient(sql, params)) as { rows: T[]; rowCount?: number };
      const rows = res.rows ?? [];
      return {
        rows,
        rowCount: rows.length > 0 ? rows.length : (res.rowCount ?? 0),
      };
    },
    async withTransaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
      const client = new Client(databaseUrl);
      await client.connect();
      try {
        await client.query('BEGIN');
        const tx: DbTx = {
          async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<DbQueryResult<R>> {
            const res = await client.query(sql, params);
            const rows = (res.rows ?? []) as R[];
            return {
              rows,
              rowCount: rows.length > 0 ? rows.length : (res.rowCount ?? 0),
            };
          },
        };
        const out = await fn(tx);
        await client.query('COMMIT');
        return out;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        await client.end().catch(() => {});
      }
    },
  };
}
