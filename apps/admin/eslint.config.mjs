import { createNextjsConfig } from '@resid/eslint-config/nextjs';

export default createNextjsConfig(import.meta.dirname, {
  ignores: ['.next/**', 'next-env.d.ts'],
});
