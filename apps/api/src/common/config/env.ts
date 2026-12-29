import path from 'node:path';
import { loadWorkspaceEnv } from '@resid/shared/server';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://resid:resid_dev_password@127.0.0.1:5433/resid'),
  REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),
  JWT_SECRET: z.string().min(16).default('change-me-jwt-access-secret-min-32-chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('change-me-jwt-refresh-secret-min-32-chars'),
  APP_ENCRYPTION_KEY: z
    .string()
    .min(16)
    .default('change-me-app-encryption-key-min-32-chars'),
  APP_ENCRYPTION_PREVIOUS_KEYS: z.string().optional().default(''),
  METRICS_TOKEN: z.string().min(8).default('change-me-internal-metrics-token'),
  TENANCY_MODE: z.enum(['multi', 'single']).default('multi'),
  SINGLE_TENANT_MERCHANT_ID: z.uuid().optional().or(z.literal('')),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  CADDY_HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(80),
  CADDY_HTTPS_PORT: z.coerce.number().int().min(1).max(65535).default(443),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RUN_WORKERS: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  WEBHOOK_BACKOFF_MS: z.coerce.number().int().min(10).max(600_000).default(10_000),
  // When true, outbound webhook delivery is allowed to reach private/loopback/link-local hosts.
  // Defaults to false; in non-production it is treated as true so local dev receivers still work.
  WEBHOOK_ALLOW_PRIVATE_HOSTS: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  // Grace window (minutes) applied before an order's reservation time when matching an inbound
  // bank credit, to absorb clock skew and SMS delivery delay. See ingest.repository matcher.
  MATCH_WINDOW_GRACE_MINUTES: z.coerce.number().int().min(0).max(120).default(5),
  // How far back (hours) a reversal/failed-deposit SMS may claw back an already-paid order.
  REVERSAL_WINDOW_HOURS: z.coerce.number().int().min(1).max(720).default(48),
  // Max inbound messages per minute a single paired device may forward. Raise for high-volume
  // (festival) merchants that funnel many deposits through one SIM; keep per-device to bound abuse.
  DEVICE_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(100_000).default(120),
  APP_RELEASES_DIR: z
    .string()
    .trim()
    .min(1)
    .default(path.resolve(process.cwd(), 'data/releases')),
  APP_BRANDS_DIR: z
    .string()
    .trim()
    .min(1)
    .default(path.resolve(process.cwd(), 'data/brands')),
  PUBLIC_BASE_URL: z.string().trim().optional().or(z.literal('')),
  CRYPTO_RATE_URL: z.string().trim().default(''),
  CRYPTO_WALLETS: z.string().trim().default(''),
  CHECKOUT_BASE_URL: z.string().trim().default('http://localhost:3002'),
  ALLOW_SIMULATE_PAYMENT: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  TELEGRAM_BOT_TOKEN: z.string().trim().optional().or(z.literal('')),
  TELEGRAM_CHAT_ID: z.string().trim().optional().or(z.literal('')),
  // The bot's @name, needed to build the deep link a shop hands its customer. Without it the hub
  // stays off, because a link to a bot nobody can name is worse than no link at all.
  TELEGRAM_BOT_USERNAME: z.string().trim().optional().or(z.literal('')),
  // Telegram signs every update with this, and it is the only thing separating a real update from
  // anyone who finds the webhook address.
  TELEGRAM_WEBHOOK_SECRET: z.string().trim().optional().or(z.literal('')),
});

export type AppEnv = z.infer<typeof envSchema>;

const PLACEHOLDER_SECRET_KEYS = [
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'APP_ENCRYPTION_KEY',
  'METRICS_TOKEN',
  'DATABASE_URL',
] as const;

function assertProductionSecrets(parsed: AppEnv): void {
  if (parsed.NODE_ENV !== 'production') {
    return;
  }
  const insecure = PLACEHOLDER_SECRET_KEYS.filter((key) => {
    const val = parsed[key];
    return val.includes('change-me') || val.includes('CHANGE_ME');
  });
  if (insecure.length > 0) {
    throw new Error(
      `Refusing to boot in production with placeholder secrets: ${insecure.join(', ')}`,
    );
  }
}

export function loadAppEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  if (raw === process.env && process.env.NODE_ENV !== 'test') {
    loadWorkspaceEnv(process.cwd());
  }
  const parsed = envSchema.parse(raw);
  assertProductionSecrets(parsed);
  return parsed;
}
