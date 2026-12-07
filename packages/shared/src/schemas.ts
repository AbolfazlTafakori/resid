import { z } from 'zod';
import {
  MAX_BANK_PATTERN_REGEX_LENGTH,
  MAX_ORDER_AMOUNT_RIAL,
  PAYMENT_LINK_DEFAULT_TTL_SECONDS,
  PAYMENT_LINK_EVENTS,
  PAYMENT_LINK_MAX_TTL_SECONDS,
  PAYMENT_LINK_MIN_TTL_SECONDS,
} from './constants.js';

export const uuidSchema = z.uuid();

export const rialAmountSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER, 'Amount exceeds safe integer bounds');

export const orderAmountSchema = z
  .number()
  .int()
  .positive('Amount must be positive')
  .max(MAX_ORDER_AMOUNT_RIAL, `Amount cannot exceed ${MAX_ORDER_AMOUNT_RIAL} Rial`);

export const merchantSettingsSchema = z.object({
  rateLimitPerMin: z.number().int().min(1).max(10000).optional(),
  orderTtlMinutes: z.number().int().min(1).max(120).optional(),
  cooldownMinutes: z.number().int().min(1).max(240).optional(),
  allowedNotificationPackages: z.array(z.string().min(1)).optional(),
  exposeCardHolder: z.boolean().optional(),
  exposeCardNumber: z.boolean().optional(),
  supportTelegram: z.string().trim().max(64).nullable().optional(),
  supportPhone: z.string().trim().max(32).nullable().optional(),
  hidePoweredBy: z.boolean().optional(),
});
export type MerchantSettings = z.infer<typeof merchantSettingsSchema>;

export const bankPatternFieldsSchema = z.object({
  amountGroup: z.number().int().min(1),
  unitGroup: z.number().int().min(1).optional(),
  cardLast4Group: z.number().int().min(1).optional(),
  refGroup: z.number().int().min(1).optional(),
  amountUnit: z.enum(['rial', 'toman']).default('rial'),
  creditKeywords: z.array(z.string().min(1)).optional(),
  debitKeywords: z.array(z.string().min(1)).optional(),
});
export type BankPatternFields = z.infer<typeof bankPatternFieldsSchema>;

export const parsedInboundSchema = z.object({
  bankCode: z.string().min(1),
  patternId: z.uuid(),
  patternVersion: z.number().int().min(1),
  amountRial: z.number().int().positive(),
  cardLast4: z.string().optional(),
  reference: z.string().optional(),
  rawAmountText: z.string(),
  amountUnit: z.enum(['rial', 'toman']),
});
export type ParsedInboundData = z.infer<typeof parsedInboundSchema>;

// Merchant API
export const createOrderSchema = z.object({
  merchant_order_ref: z.string().trim().min(1).max(128),
  base_amount_rial: orderAmountSchema,
  card_id: uuidSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const createOrderResponseSchema = z.object({
  order_id: uuidSchema,
  total_amount_rial: z.number().int().positive(),
  code: z.number().int().positive(),
  expires_at: z.iso.datetime(),
  card_number_masked: z.string(),
});
export type CreateOrderResponse = z.infer<typeof createOrderResponseSchema>;

// Device API
export const heartbeatEventEntrySchema = z.object({
  ts: z.string().trim().min(1).max(64),
  level: z.string().trim().min(1).max(16),
  category: z.string().trim().min(1).max(32),
  message: z.string().trim().min(1).max(500),
  detail: z.string().trim().max(1000).nullable().optional(),
});
export type HeartbeatEventEntry = z.infer<typeof heartbeatEventEntrySchema>;

export const pairDeviceSchema = z.object({
  pairing_code: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'Pairing code must be exactly 8 numeric digits'),
  device_uuid: z.string().trim().min(4).max(128),
  merchant_id: uuidSchema.optional(),
  label: z.string().trim().min(1).max(120).optional(),
  app_version: z.string().trim().max(64).optional(),
  version_code: z.coerce.number().int().min(1).optional(),
  sim_label: z.string().trim().max(64).optional(),
  model: z.string().trim().max(120).optional(),
  manufacturer: z.string().trim().max(120).optional(),
  android_version: z.string().trim().max(64).optional(),
  dev_override: z.boolean().optional(),
  dev_override_code: z.string().trim().length(32).optional(),
});
export type PairDeviceInput = z.infer<typeof pairDeviceSchema>;

export const heartbeatDeviceSchema = z.object({
  battery: z.number().int().min(0).max(100),
  network: z.string().trim().min(1).max(32),
  notif_access: z.boolean(),
  app_version: z.string().trim().min(1).max(64),
  version_code: z.number().int().min(1).max(1_000_000).optional(),
  version_name: z.string().trim().min(1).max(64).optional(),
  model: z.string().trim().max(120).optional(),
  android_version: z.string().trim().max(64).optional(),
  manufacturer: z.string().trim().max(120).optional(),
  battery_optimized: z.boolean().optional(),
  exact_alarm: z.boolean().optional(),
  sim_count: z.number().int().min(0).max(16).optional(),
  queue_depth: z.number().int().min(0).max(100000).optional(),
  last_sms_at: z.iso.datetime({ offset: true }).nullable().optional(),
  dev_override: z.boolean().optional(),
  dev_override_code: z.string().trim().length(32).optional(),
  recent_events: z.array(heartbeatEventEntrySchema).max(20).optional(),
});
export type HeartbeatDeviceInput = z.infer<typeof heartbeatDeviceSchema>;

export const ingestMessageSchema = z.object({
  source: z.enum(['sms', 'notification']),
  sender: z.string().trim().min(1).max(128),
  package_name: z.string().trim().max(255).nullable().optional(),
  body: z.string().min(1).max(4000),
  bank_ts: z.iso.datetime({ offset: true }),
});
export type IngestMessageInput = z.infer<typeof ingestMessageSchema>;

// Admin Auth
export const loginSchema = z.object({
  email: z.email().trim(),
  password: z.string().min(8).max(128),
  totp_code: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
  remember_me: z.boolean().optional().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshTokenBodySchema = z
  .object({
    refresh_token: z.string().trim().min(16).max(2048).optional(),
  })
  .optional()
  .default({});
export type RefreshTokenBodyInput = z.infer<typeof refreshTokenBodySchema>;

export const verifyTotpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});
export type VerifyTotpInput = z.infer<typeof verifyTotpSchema>;

export const changePasswordSchema = z.object({
  current_password: z.string().min(8).max(128),
  new_password: z
    .string()
    .min(10, 'New password must be at least 10 characters')
    .max(128),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// Admin Merchants
export const createMerchantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/),
  webhook_url: z.url().nullable().optional(),
  settings: merchantSettingsSchema.optional(),
});
export type CreateMerchantInput = z.infer<typeof createMerchantSchema>;

export const updateMerchantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  webhook_url: z.url().nullable().optional(),
  rotate_webhook_secret: z.boolean().optional(),
  settings: merchantSettingsSchema.optional(),
});
export type UpdateMerchantInput = z.infer<typeof updateMerchantSchema>;

// Admin Users
export const inviteUserSchema = z.object({
  email: z.email().trim(),
  password: z.string().min(8).max(128),
  role: z.enum(['owner', 'admin', 'support']),
});
export type InviteUserInput = z.infer<typeof inviteUserSchema>;

export const updateUserRoleSchema = z.object({
  role: z.enum(['owner', 'admin', 'support']),
});
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

// Admin API Keys
export const createApiKeySchema = z.object({
  scopes: z.array(z.string().min(1)).min(1).default(['orders:read', 'orders:write']),
  expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

// Admin Cards
export const createCardSchema = z
  .object({
    bank_code: z.string().trim().min(2).max(32),
    card_number: z
      .string()
      .trim()
      .regex(/^\d{16}$/, 'Card number must be exactly 16 digits')
      .optional(),
    card_number_masked: z.string().trim().min(10).max(32).optional(),
    sheba: z
      .string()
      .trim()
      .regex(/^IR\d{24}$/, 'SHEBA must match IR followed by 24 digits'),
    owner_name: z.string().trim().min(2).max(120),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine((v) => Boolean(v.card_number_masked || v.card_number), {
    error: 'Either card_number or card_number_masked is required',
  });
export type CreateCardInput = z.infer<typeof createCardSchema>;

export const updateCardSchema = z.object({
  bank_code: z.string().trim().min(2).max(32).optional(),
  card_number: z
    .string()
    .trim()
    .regex(/^\d{16}$/, 'Card number must be exactly 16 digits')
    .nullable()
    .optional(),
  card_number_masked: z.string().trim().min(10).max(32).optional(),
  sheba: z
    .string()
    .trim()
    .regex(/^IR\d{24}$/)
    .optional(),
  owner_name: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
export type UpdateCardInput = z.infer<typeof updateCardSchema>;

// Admin Devices
export const createDevicePairingSchema = z.object({
  card_id: uuidSchema,
  label: z.string().trim().min(1).max(120),
  sim_label: z.string().trim().max(64).nullable().optional(),
});
export type CreateDevicePairingInput = z.infer<typeof createDevicePairingSchema>;

// Admin Bank Patterns
export const createBankPatternSchema = z.object({
  bank_code: z.string().trim().min(2).max(32),
  priority: z.number().int().min(1).max(10000),
  regex: z.string().min(1).max(MAX_BANK_PATTERN_REGEX_LENGTH),
  fields: bankPatternFieldsSchema,
  active: z.boolean().default(true),
});
export type CreateBankPatternInput = z.infer<typeof createBankPatternSchema>;

export const updateBankPatternSchema = z.object({
  bank_code: z.string().trim().min(2).max(32).optional(),
  priority: z.number().int().min(1).max(10000).optional(),
  regex: z.string().min(1).max(MAX_BANK_PATTERN_REGEX_LENGTH).optional(),
  fields: bankPatternFieldsSchema.optional(),
  active: z.boolean().optional(),
});
export type UpdateBankPatternInput = z.infer<typeof updateBankPatternSchema>;

export const testBankPatternSchema = z.object({
  regex: z.string().min(1).max(MAX_BANK_PATTERN_REGEX_LENGTH),
  fields: bankPatternFieldsSchema,
  sample_text: z.string().min(1).max(4000),
  bank_code: z.string().trim().min(1).max(32).optional(),
});
export type TestBankPatternInput = z.infer<typeof testBankPatternSchema>;

export const createBankSenderSchema = z.object({
  bank_code: z.string().trim().min(2).max(32),
  sender: z.string().trim().min(1).max(64),
});
export type CreateBankSenderInput = z.infer<typeof createBankSenderSchema>;

export const createBankPackageSchema = z.object({
  bank_code: z.string().trim().min(2).max(32),
  package_name: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/, 'Invalid Android package name'),
  app_name_fa: z.string().trim().min(1).max(120),
  verified: z.boolean().default(false),
  active: z.boolean().default(true),
});
export type CreateBankPackageInput = z.infer<typeof createBankPackageSchema>;

export const updateBankPackageSchema = z.object({
  bank_code: z.string().trim().min(2).max(32).optional(),
  app_name_fa: z.string().trim().min(1).max(120).optional(),
  verified: z.boolean().optional(),
  active: z.boolean().optional(),
});
export type UpdateBankPackageInput = z.infer<typeof updateBankPackageSchema>;

export const addBankPatternSampleSchema = z.object({
  sample_text: z.string().trim().min(1).max(4000),
});
export type AddBankPatternSampleInput = z.infer<typeof addBankPatternSampleSchema>;

// App Releases (Self-Update)
export const publishAppReleaseSchema = z.object({
  version_code: z.coerce.number().int().min(1).max(1_000_000),
  version_name: z.string().trim().min(1).max(64),
  min_supported_version_code: z.coerce.number().int().min(1).max(1_000_000).default(1),
  force: z.coerce.boolean().default(false),
  notes: z.string().trim().max(2000).default(''),
});
export type PublishAppReleaseInput = z.infer<typeof publishAppReleaseSchema>;

export const updateAppReleaseSchema = z.object({
  active: z.boolean().optional(),
  force: z.boolean().optional(),
  min_supported_version_code: z.number().int().min(1).max(1_000_000).optional(),
  notes: z.string().trim().max(2000).optional(),
});
export type UpdateAppReleaseInput = z.infer<typeof updateAppReleaseSchema>;

// Admin Unmatched
export const confirmUnmatchedSchema = z.object({
  order_id: uuidSchema,
});
export type ConfirmUnmatchedInput = z.infer<typeof confirmUnmatchedSchema>;

export const ignoreUnmatchedSchema = z
  .object({
    reason: z.string().trim().max(255).optional(),
  })
  .optional()
  .default({});
export type IgnoreUnmatchedInput = z.infer<typeof ignoreUnmatchedSchema>;

// Pagination query
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  export: z.enum(['csv']).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// Payment Links API (Merchant & Public)
export const createPaymentLinkSchema = z.object({
  base_amount_rial: orderAmountSchema,
  order_ref: z.string().trim().min(1).max(128).optional(),
  callback_url: z
    .url()
    .refine((val) => val.startsWith('http://') || val.startsWith('https://'), {
      error: 'callback_url must use http or https scheme',
    })
    .optional(),
  customer_ref: z.string().trim().min(1).max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  ttl_seconds: z.coerce
    .number()
    .int()
    .min(PAYMENT_LINK_MIN_TTL_SECONDS)
    .max(PAYMENT_LINK_MAX_TTL_SECONDS)
    .default(PAYMENT_LINK_DEFAULT_TTL_SECONDS),
  card_id: uuidSchema.optional(),
});
export type CreatePaymentLinkInput = z.infer<typeof createPaymentLinkSchema>;

export const createPaymentLinkResponseSchema = z.object({
  id: z.string(),
  url: z.url(),
  order_id: uuidSchema,
  order_ref: z.string(),
  base_amount_rial: z.number().int().positive(),
  total_amount_rial: z.number().int().positive(),
  code: z.number().int().positive(),
  expires_at: z.iso.datetime(),
  card_number_masked: z.string(),
});
export type CreatePaymentLinkResponse = z.infer<typeof createPaymentLinkResponseSchema>;

export const publicPaymentLinkSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'paid', 'expired', 'cancelled']),
  order_ref: z.string(),
  base_amount_rial: z.number().int().positive(),
  code: z.number().int().positive(),
  total_amount_rial: z.number().int().positive(),
  total_toman: z.number().nonnegative(),
  card_number: z.string(),
  card_number_masked: z.string(),
  is_card_masked: z.boolean(),
  card_holder_name: z.string().nullable(),
  bank_code: z.string(),
  bank_name_fa: z.string(),
  bank_logo_key: z.string(),
  merchant_name: z.string(),
  support_telegram: z.string().nullable(),
  support_phone: z.string().nullable(),
  hide_powered_by: z.boolean(),
  callback_url: z.string().nullable(),
  expires_at: z.iso.datetime(),
  paid_at: z.iso.datetime().nullable(),
  updated_at: z.iso.datetime(),
  viewed_at: z.iso.datetime().nullable(),
});
export type PublicPaymentLink = z.infer<typeof publicPaymentLinkSchema>;

export const paymentLinkStatusResponseSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'paid', 'expired', 'cancelled']),
  paid_at: z.iso.datetime().nullable(),
  expires_at: z.iso.datetime(),
  total_rial: z.number().int().positive(),
  order_ref: z.string(),
  inbound_source: z.enum(['sms', 'notification', 'manual']).nullable(),
});
export type PaymentLinkStatusResponse = z.infer<typeof paymentLinkStatusResponseSchema>;

// Webhook Endpoints & Events
export const createWebhookEndpointSchema = z.object({
  url: z
    .url()
    .refine((val) => val.startsWith('http://') || val.startsWith('https://'), {
      error: 'Webhook URL must use http or https scheme',
    }),
  events: z.array(z.enum(PAYMENT_LINK_EVENTS)).max(20).optional().default([]),
  description: z.string().trim().max(255).optional(),
  active: z.boolean().optional().default(true),
});
export type CreateWebhookEndpointInput = z.infer<typeof createWebhookEndpointSchema>;

export const updateWebhookEndpointSchema = z.object({
  url: z
    .url()
    .refine((val) => val.startsWith('http://') || val.startsWith('https://'), {
      error: 'Webhook URL must use http or https scheme',
    })
    .optional(),
  events: z.array(z.enum(PAYMENT_LINK_EVENTS)).max(20).optional(),
  description: z.string().trim().max(255).nullable().optional(),
  active: z.boolean().optional(),
  rotate_secret: z.boolean().optional(),
});
export type UpdateWebhookEndpointInput = z.infer<typeof updateWebhookEndpointSchema>;

export const webhookEventEnvelopeSchema = z.object({
  id: uuidSchema,
  event: z.enum(PAYMENT_LINK_EVENTS),
  created_at: z.iso.datetime(),
  data: z.object({
    payment_link_id: z.string().nullable(),
    order_ref: z.string().nullable(),
    total_rial: z.number().int().nonnegative(),
    status: z.string(),
    paid_at: z.iso.datetime().nullable().optional(),
    inbound_source: z.string().nullable().optional(),
    inbound_id: uuidSchema.optional(),
  }),
});
export type WebhookEventEnvelope = z.infer<typeof webhookEventEnvelopeSchema>;
