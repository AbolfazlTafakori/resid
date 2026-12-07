import globals from 'globals';
import tseslint from 'typescript-eslint';
import { baseConfig, createConfig } from './base.mjs';

export const nextjsConfig = tseslint.config(...baseConfig, {
  languageOptions: {
    globals: {
      ...globals.browser,
      ...globals.node,
    },
  },
  rules: {
    '@typescript-eslint/no-misused-promises': [
      'error',
      { checksVoidReturn: { attributes: false } },
    ],
  },
});

export function createNextjsConfig(tsconfigRootDir, ...extra) {
  return createConfig(nextjsConfig, tsconfigRootDir, ...extra);
}

export default nextjsConfig;
