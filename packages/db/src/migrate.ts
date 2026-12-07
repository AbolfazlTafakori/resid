import path from 'node:path';
import { loadWorkspaceEnv } from '@resid/shared/server';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb, createDbPool } from './index.js';

export async function runMigrations(connectionString: string): Promise<void> {
  const pool = createDbPool(connectionString);
  const db = createDb(pool);
  try {
    const migrationsFolder = path.resolve(__dirname, '../drizzle');
    await migrate(db, { migrationsFolder });
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  loadWorkspaceEnv(__dirname);
  const connectionString =
    process.env.DATABASE_URL ?? 'postgresql://resid:resid_dev_password@127.0.0.1:5433/resid';
  console.log('Running Drizzle migrations...');
  await runMigrations(connectionString);
  console.log('Migrations applied cleanly.');
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
