import { createNextjsConfig } from '@resid/eslint-config/nextjs';

export default createNextjsConfig(import.meta.dirname, {
  ignores: ['.next/**', 'next-env.d.ts', 'public/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@resid/db',
              '@resid/db/*',
              '@resid/api',
              '@resid/api/*',
              '../api/**',
              '../../api/**',
              '../admin/**',
              '../../admin/**',
            ],
            message: 'apps/checkout may import only @resid/shared (never API internals or DB schema).',
          },
        ],
      },
    ],
  },
});
