import { loadWorkspaceEnv } from '@resid/shared/server';
import { defineConfig } from 'drizzle-kit';

loadWorkspaceEnv(__dirname);

export default defineConfig({
  schema: './src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://resid:resid_dev_password@127.0.0.1:5433/resid',
  },
});
