import tseslint from 'typescript-eslint';
import { baseConfig, createConfig } from './base.mjs';

export const nestConfig = tseslint.config(
  ...baseConfig,
  {
    rules: {
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      '@typescript-eslint/no-non-null-assertion': 'error',
      complexity: ['error', 12],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
      'max-params': ['error', 5],
    },
  },
  {
    files: ['src/modules/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*/*.repository', '../*/*.dto', '../*/*.controller', '../../worker/*.processor'],
              message:
                'Cross-module internal imports are forbidden; import only the public exported NestJS module/service.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      'max-lines-per-function': 'off',
      'max-params': 'off',
      complexity: 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
);

export function createNestConfig(tsconfigRootDir, ...extra) {
  return createConfig(nestConfig, tsconfigRootDir, ...extra);
}

export default nestConfig;
