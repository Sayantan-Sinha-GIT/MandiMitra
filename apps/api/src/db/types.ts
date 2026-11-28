export interface DbQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbTx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<DbQueryResult<T>>;
}

export interface DbClient extends DbTx {
  withTransaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}
