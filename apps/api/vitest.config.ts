import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/unit/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/modules/orders/orders.service.ts',
        'src/modules/ingest/ingest.service.ts',
        'src/modules/devices/devices.service.ts',
        'src/modules/auth/auth.service.ts',
        'src/modules/webhooks/webhooks.service.ts',
        'src/modules/unmatched/unmatched.service.ts',
        'src/worker/**/*.ts',
        'src/common/**/*.ts',
      ],
    },
  },
});
