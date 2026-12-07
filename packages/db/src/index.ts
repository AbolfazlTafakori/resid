import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export * from './schema.js';
export * from './bank-catalog.js';
export type ResidDatabase = NodePgDatabase<typeof schema>;

export function createDbPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    query_timeout: 15_000,
  });
}

export function createDb(pool: Pool): ResidDatabase {
  return drizzle(pool, { schema });
}
