import { z } from 'zod';
import {
  BRAND_LOGO_POSITIONS,
  BRAND_RADIUS_VALUES,
  MAX_BANK_PATTERN_REGEX_LENGTH,
  MAX_ORDER_AMOUNT_RIAL,
  PAYMENT_LINK_DEFAULT_TTL_SECONDS,
  PAYMENT_LINK_EVENTS,
  PAYMENT_LINK_MAX_TTL_SECONDS,
  PAYMENT_LINK_MIN_TTL_SECONDS,
} from './constants.js';
import { TRANSACTION_KIND_CODES } from './transactions.js';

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
  supportUrl: z.string().trim().max(255).nullable().optional(),
  callbackUrl: z.url().nullable().optional(),
  callbackButtonText: z.string().trim().max(64).nullable().optional(),
  successText: z.string().trim().max(500).nullable().optional(),
  maxAutoConfirmRial: z.number().int().positive().max(MAX_ORDER_AMOUNT_RIAL).nullable().optional(),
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
  /** The merchant's account named in the message; `*` stands for a masked part. */
  accountNumber: z.string().optional(),
  reference: z.string().optional(),
  rawAmountText: z.string(),
  amountUnit: z.enum(['rial', 'toman']),
  /** Absent on rows stored before classification existed. */
  transactionKind: z.enum(TRANSACTION_KIND_CODES).optional(),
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
  webhook_url: z
    .url()
    .refine((v) => /^https?:\/\//i.test(v), { error: 'webhook_url must use http or https scheme' })
    .nullable()
    .optional(),
  settings: merchantSettingsSchema.optional(),
});
export type CreateMerchantInput = z.infer<typeof createMerchantSchema>;

export const updateMerchantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  webhook_url: z
    .url()
    .refine((v) => /^https?:\/\//i.test(v), { error: 'webhook_url must use http or https scheme' })
    .nullable()
    .optional(),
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
const accountNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{4,26}$/, 'Account number must be 4 to 26 digits');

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
      .regex(/^(?:IR\d{24})?$/, 'SHEBA must be empty or IR followed by 24 digits'),
    account_number: accountNumberSchema.nullable().optional(),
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
    .regex(/^(?:IR\d{24})?$/)
    .optional(),
  account_number: accountNumberSchema.nullable().optional(),
  owner_name: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
export type UpdateCardInput = z.infer<typeof updateCardSchema>;

/** The other shops that may take payments on the card; replaces the previous list. */
export const updateCardSharesSchema = z.object({
  merchant_ids: z.array(uuidSchema).max(50),
});
export type UpdateCardSharesInput = z.infer<typeof updateCardSharesSchema>;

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

export const publicBrandSchema = z.object({
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bg: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  radius: z.enum(BRAND_RADIUS_VALUES),
  font_scale: z.number().min(0.85).max(1.25),
  logo_url: z.string().nullable(),
  logo_position: z.enum(BRAND_LOGO_POSITIONS),
  instructions_text: z.string().nullable(),
  success_text: z.string().nullable(),
  show_powered_by: z.boolean(),
  support_url: z.string().nullable(),
});
export type PublicBrand = z.infer<typeof publicBrandSchema>;

export const publicPaymentLinkSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'paid', 'paid_review', 'expired', 'cancelled', 'reversed']),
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
  signed_callback_url: z.string().nullable().optional(),
  callback_button_text: z.string().nullable().optional(),
  brand: publicBrandSchema,
  expires_at: z.iso.datetime(),
  paid_at: z.iso.datetime().nullable(),
  updated_at: z.iso.datetime(),
  viewed_at: z.iso.datetime().nullable(),
});
export type PublicPaymentLink = z.infer<typeof publicPaymentLinkSchema>;

export const paymentLinkStatusResponseSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'paid', 'paid_review', 'expired', 'cancelled', 'reversed']),
  paid_at: z.iso.datetime().nullable(),
  expires_at: z.iso.datetime(),
  total_rial: z.number().int().positive(),
  order_ref: z.string(),
  inbound_source: z.enum(['sms', 'notification', 'manual']).nullable(),
  signed_callback_url: z.string().nullable().optional(),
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
    order_id: uuidSchema.optional(),
    payment_page_id: uuidSchema.optional(),
    crypto: z
      .object({ asset: z.string(), network: z.string(), amount: z.string(), txid: z.string() })
      .optional(),
  }),
});
export type WebhookEventEnvelope = z.infer<typeof webhookEventEnvelopeSchema>;

// Phase 7: Merchant Accounts, Brand Profiles, Plans, Whitelist Proposals & Self-Service Settings
export const hexColorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be #RRGGBB');

export const updateMerchantBrandSchema = z.object({
  accent_color: hexColorSchema.optional(),
  bg_color: hexColorSchema.nullable().optional(),
  radius: z.enum(BRAND_RADIUS_VALUES).optional(),
  font_scale: z.coerce.number().min(0.85).max(1.25).optional(),
  logo_position: z.enum(BRAND_LOGO_POSITIONS).optional(),
  instructions_text: z.string().trim().max(500).nullable().optional(),
  success_text: z.string().trim().max(500).nullable().optional(),
  show_powered_by: z.boolean().optional(),
  logo_url: z.string().trim().max(500).nullable().optional(),
});
export type UpdateMerchantBrandInput = z.infer<typeof updateMerchantBrandSchema>;

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  display_name_fa: z.string().trim().min(2).max(120),
  fee_percent: z.coerce.number().min(0).max(50),
  min_amount_rial: z.coerce.number().int().min(1000).max(MAX_ORDER_AMOUNT_RIAL),
  max_amount_rial: z.coerce.number().int().min(1000).max(MAX_ORDER_AMOUNT_RIAL),
  auto_confirm_limit_rial: z.coerce.number().int().positive().max(MAX_ORDER_AMOUNT_RIAL).nullable().optional(),
  features: z.record(z.string(), z.unknown()).optional().default({}),
  active: z.boolean().optional().default(true),
});
export type CreatePlanInput = z.infer<typeof createPlanSchema>;

export const updatePlanSchema = z.object({
  display_name_fa: z.string().trim().min(2).max(120).optional(),
  fee_percent: z.coerce.number().min(0).max(50).optional(),
  min_amount_rial: z.coerce.number().int().min(1000).max(MAX_ORDER_AMOUNT_RIAL).optional(),
  max_amount_rial: z.coerce.number().int().min(1000).max(MAX_ORDER_AMOUNT_RIAL).optional(),
  auto_confirm_limit_rial: z.coerce.number().int().positive().max(MAX_ORDER_AMOUNT_RIAL).nullable().optional(),
  features: z.record(z.string(), z.unknown()).optional(),
  active: z.boolean().optional(),
});
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

export const assignMerchantPlanSchema = z.object({
  plan_id: uuidSchema.nullable(),
});
export type AssignMerchantPlanInput = z.infer<typeof assignMerchantPlanSchema>;

export const inviteMerchantAccountSchema = z.object({
  email: z.email().trim(),
  role: z.enum(['owner', 'admin', 'support']).optional().default('owner'),
});
export type InviteMerchantAccountInput = z.infer<typeof inviteMerchantAccountSchema>;

export const updateMerchantSettingsSelfSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  callback_url: z
    .url()
    .refine((v) => v.startsWith('http://') || v.startsWith('https://'), {
      error: 'callback_url must use http or https scheme',
    })
    .nullable()
    .optional(),
  callback_button_text: z.string().trim().max(64).nullable().optional(),
  success_text: z.string().trim().max(500).nullable().optional(),
  support_url: z.string().trim().max(255).nullable().optional(),
  support_telegram: z.string().trim().max(64).nullable().optional(),
  support_phone: z.string().trim().max(32).nullable().optional(),
  max_auto_confirm_rial: z.number().int().positive().max(MAX_ORDER_AMOUNT_RIAL).nullable().optional(),
  order_ttl_minutes: z.number().int().min(1).max(120).optional(),
  cooldown_minutes: z.number().int().min(1).max(240).optional(),
  expose_card_holder: z.boolean().optional(),
  expose_card_number: z.boolean().optional(),
  rotate_webhook_secret: z.boolean().optional(),
});
export type UpdateMerchantSettingsSelfInput = z.infer<typeof updateMerchantSettingsSelfSchema>;

export const createSenderProposalSchema = z.object({
  inbound_id: uuidSchema.optional(),
  bank_code: z.string().trim().min(2).max(32),
  sender: z.string().trim().min(1).max(64),
  note: z.string().trim().max(500).optional(),
});
export type CreateSenderProposalInput = z.infer<typeof createSenderProposalSchema>;

export const reviewSenderProposalSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});
export type ReviewSenderProposalInput = z.infer<typeof reviewSenderProposalSchema>;
