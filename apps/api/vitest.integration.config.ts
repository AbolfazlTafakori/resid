import ts from 'typescript';
import type { Plugin } from 'vitest/config';
import { defineConfig } from 'vitest/config';

function nestDecoratorMetadataPlugin(): Plugin {
  return {
    name: 'nest-decorator-metadata',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.ts') || id.includes('node_modules') || id.endsWith('.d.ts')) {
        return null;
      }
      const result = ts.transpileModule(code, {
        fileName: id,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          sourceMap: true,
          esModuleInterop: true,
        },
      });
      return {
        code: result.outputText,
        map: result.sourceMapText ? (JSON.parse(result.sourceMapText) as Record<string, unknown>) : null,
      };
    },
  };
}

export default defineConfig({
  plugins: [nestDecoratorMetadataPlugin()],
  test: {
    globals: false,
    environment: 'node',
    include: ['test/integration/**/*.spec.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
