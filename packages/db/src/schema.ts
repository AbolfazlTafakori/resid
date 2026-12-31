import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  smallint,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { BankPatternFields, MerchantSettings, ParsedInboundData } from '@resid/shared';

export const merchantStatusEnum = pgEnum('merchant_status', ['active', 'suspended']);
export const userStatusEnum = pgEnum('user_status', ['active', 'disabled']);
export const userRoleEnum = pgEnum('user_role', ['owner', 'merchant']);
export const merchantRoleEnum = pgEnum('merchant_role', ['owner', 'admin', 'support']);
export const cardStatusEnum = pgEnum('card_status', ['active', 'inactive']);
export const deviceStatusEnum = pgEnum('device_status', ['pending', 'active', 'disabled']);
export const orderStatusEnum = pgEnum('order_status', [
  'pending',
  'paid',
  'paid_review',
  'expired',
  'cooling',
  'cancelled',
  'reversed',
]);
export const inboundSourceEnum = pgEnum('inbound_source', ['sms', 'notification']);
export const inboundMatchStatusEnum = pgEnum('inbound_match_status', [
  'new',
  'matched',
  'unmatched',
  'ignored',
  'invalid',
  'reversed',
]);
export const webhookDeliveryStatusEnum = pgEnum('webhook_delivery_status', [
  'pending',
  'sent',
  'failed',
]);
export const paymentLinkStatusEnum = pgEnum('payment_link_status', [
  'pending',
  'paid',
  'paid_review',
  'expired',
  'cancelled',
  'reversed',
]);
export const brandRadiusEnum = pgEnum('brand_radius', ['sm', 'md', 'lg', 'full']);
export const brandLogoPositionEnum = pgEnum('brand_logo_position', ['top', 'center', 'inline']);
export const senderProposalStatusEnum = pgEnum('sender_proposal_status', [
  'pending',
  'approved',
  'rejected',
]);

export const plans = pgTable('plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  displayNameFa: text('display_name_fa').notNull(),
  feePercent: numeric('fee_percent', { precision: 5, scale: 2 }).notNull().default('2.00'),
  minAmountRial: bigint('min_amount_rial', { mode: 'bigint' }).notNull().default(sql`10000`),
  maxAmountRial: bigint('max_amount_rial', { mode: 'bigint' })
    .notNull()
    .default(sql`2000000000`),
  autoConfirmLimitRial: bigint('auto_confirm_limit_rial', { mode: 'bigint' }),
  features: jsonb('features').$type<Record<string, unknown>>().notNull().default({}),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const merchants = pgTable('merchants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  status: merchantStatusEnum('status').notNull().default('active'),
  planId: uuid('plan_id').references(() => plans.id, { onDelete: 'set null' }),
  webhookUrl: text('webhook_url'),
  webhookSecret: text('webhook_secret'),
  settings: jsonb('settings').$type<MerchantSettings>().notNull().default({}),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('owner'),
  totpSecret: text('totp_secret'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  totpRequired: boolean('totp_required').notNull().default(false),
  status: userStatusEnum('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const merchantUsers = pgTable(
  'merchant_users',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    role: merchantRoleEnum('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.merchantId] })],
);

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  merchantId: uuid('merchant_id')
    .notNull()
    .references(() => merchants.id, { onDelete: 'cascade' }),
  keyId: text('key_id').notNull().unique(),
  keySecretHash: text('key_secret_hash').notNull(),
  scopes: text('scopes').array().notNull(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cards = pgTable('cards', {
  id: uuid('id').defaultRandom().primaryKey(),
  merchantId: uuid('merchant_id')
    .notNull()
    .references(() => merchants.id, { onDelete: 'cascade' }),
  bankCode: text('bank_code').notNull(),
  cardNumberMasked: text('card_number_masked').notNull(),
  cardNumberEncrypted: text('card_number_encrypted'),
  sheba: text('sheba').notNull(),
  /** As printed in the bank's SMS; tells apart several accounts that share one sender. */
  accountNumber: text('account_number'),
  ownerName: text('owner_name').notNull(),
  status: cardStatusEnum('status').notNull().default('active'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Other shops of the same owner that also take payments on a card. */
export const cardShares = pgTable(
  'card_shares',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.cardId, t.merchantId] }),
    index('idx_card_shares_merchant').on(t.merchantId),
  ],
);

/** A phone that may only read one shop's sales. */
export const reportViewers = pgTable(
  'report_viewers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    codeHash: text('code_hash'),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true }),
    tokenHash: text('token_hash').unique(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_report_viewers_merchant').on(t.merchantId),
    uniqueIndex('uniq_report_viewer_code').on(t.codeHash),
  ],
);

export const devices = pgTable('devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  merchantId: uuid('merchant_id')
    .notNull()
    .references(() => merchants.id, { onDelete: 'cascade' }),
  cardId: uuid('card_id')
    .notNull()
    .references(() => cards.id, { onDelete: 'restrict' }),
  deviceUuid: text('device_uuid').unique(),
  label: text('label').notNull(),
  hmacSecretHash: text('hmac_secret_hash'),
  simLabel: text('sim_label'),
  status: deviceStatusEnum('status').notNull().default('pending'),
  pairingCode: text('pairing_code'),
  pairingCodeHash: text('pairing_code_hash'),
  pairingExpiresAt: timestamp('pairing_expires_at', { withTimezone: true }),
  lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
  appVersion: text('app_version'),
  versionCode: integer('version_code'),
  deviceModel: text('device_model'),
  androidVersion: text('android_version'),
  manufacturer: text('manufacturer'),
  batteryOptimized: boolean('battery_optimized'),
  exactAlarm: boolean('exact_alarm'),
  simCount: integer('sim_count'),
  lastSmsAt: timestamp('last_sms_at', { withTimezone: true }),
  battery: integer('battery'),
  network: text('network'),
  notifAccess: boolean('notif_access').notNull().default(false),
  devOverride: boolean('dev_override').notNull().default(false),
  devOverrideCode: text('dev_override_code'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// The extra merchants one relay phone also carries, besides the merchant it is paired with. A phone
// stands next to a set of bank accounts and reads their SMS; which shop a deposit belongs to is settled
// by the card the message names, not by the phone, so one phone can serve several shops at once. The
// phone itself knows nothing about this: it relays the same messages either way.
export const deviceMerchants = pgTable(
  'device_merchants',
  {
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.deviceId, t.merchantId] }),
    index('idx_device_merchants_merchant').on(t.merchantId),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    cardId: uuid('card_id').references(() => cards.id, { onDelete: 'restrict' }),
    cryptoDepositId: uuid('crypto_deposit_id').unique().references(() => cryptoDeposits.id),
    merchantOrderRef: text('merchant_order_ref').notNull(),
    baseAmountRial: bigint('base_amount_rial', { mode: 'bigint' }).notNull(),
    code: integer('code').notNull(),
    totalAmountRial: bigint('total_amount_rial', { mode: 'bigint' }).notNull(),
    feeRial: bigint('fee_rial', { mode: 'bigint' }).notNull().default(sql`0`),
    netRial: bigint('net_rial', { mode: 'bigint' }).notNull().default(sql`0`),
    status: orderStatusEnum('status').notNull().default('pending'),
    reservedAt: timestamp('reserved_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    cooldownUntil: timestamp('cooldown_until', { withTimezone: true }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    escalatedAt: timestamp('escalated_at', { withTimezone: true }),
    matchedInboundId: uuid('matched_inbound_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('orders_payment_origin', sql`(${t.cardId} IS NOT NULL AND ${t.cryptoDepositId} IS NULL) OR
      (${t.cardId} IS NULL AND ${t.cryptoDepositId} IS NOT NULL AND ${t.status}='paid' AND ${t.matchedInboundId} IS NULL AND ${t.paidAt} IS NOT NULL AND ${t.code}=0)`),
    unique('orders_merchant_id_merchant_order_ref_key').on(t.merchantId, t.merchantOrderRef),
    // Per card, not per shop: several shops can take payments on one card.
    uniqueIndex('uniq_open_card_amount')
      .on(t.cardId, t.totalAmountRial)
      .where(sql`${t.status} IN ('pending', 'cooling')`),
    index('idx_orders_card_amount').on(t.cardId, t.totalAmountRial),
    index('idx_orders_merchant_paid').on(t.merchantId, t.paidAt),
  ],
);

export const inboundMessages = pgTable(
  'inbound_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'restrict' }),
    cardId: uuid('card_id').references(() => cards.id, { onDelete: 'set null' }),
    source: inboundSourceEnum('source').notNull(),
    dedupeHash: text('dedupe_hash').notNull().unique(),
    sender: text('sender').notNull(),
    packageName: text('package_name'),
    body: text('body').notNull(),
    bankTs: timestamp('bank_ts', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    parsed: jsonb('parsed').$type<ParsedInboundData | null>(),
    matchStatus: inboundMatchStatusEnum('match_status').notNull().default('new'),
    matchedOrderId: uuid('matched_order_id').references(() => orders.id, { onDelete: 'set null' }),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_inbound_new')
      .on(t.merchantId, t.receivedAt)
      .where(sql`${t.matchStatus} = 'new'`),
    index('idx_inbound_device_sender').on(t.deviceId, sql`lower(${t.sender})`),
  ],
);

export const bankPatterns = pgTable('bank_patterns', {
  id: uuid('id').defaultRandom().primaryKey(),
  bankCode: text('bank_code').notNull(),
  priority: integer('priority').notNull(),
  regex: text('regex').notNull(),
  fields: jsonb('fields').$type<BankPatternFields>().notNull(),
  active: boolean('active').notNull().default(true),
  version: integer('version').notNull().default(1),
  verifiedSamples: jsonb('verified_samples').$type<string[]>().notNull().default([]),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bankSenders = pgTable(
  'bank_senders',
  {
    bankCode: text('bank_code').notNull(),
    sender: text('sender').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.bankCode, t.sender] })],
);

export const webhookEndpoints = pgTable(
  'webhook_endpoints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    secretEncrypted: text('secret_encrypted').notNull(),
    events: text('events').array().notNull().default(sql`'{}'::text[]`),
    description: text('description'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_webhook_endpoints_merchant_active').on(t.merchantId, t.active)],
);

// A shop's own standing payment page: one address it can hand out or print, where a payer types what
// they owe and is sent to an ordinary payment link for that amount. The page itself never holds a
// payment — it only makes them — so a hundred people may use the same address at once, each getting
// their own amount, their own account to pay, and their own receipt.
export const paymentPages = pgTable(
  'payment_pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: text('public_id').notNull(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    note: text('note'),
    // The shop may insist the payer sends enough to be worth banking, and cap what it will take at
    // once. Null means the only ceiling is the one the bank puts on a single transfer.
    minAmountRial: bigint('min_amount_rial', { mode: 'bigint' }).notNull().default(sql`10000`),
    maxAmountRial: bigint('max_amount_rial', { mode: 'bigint' }),
    // Which account to be paid into. Null lets the usual card rules choose, as a fixed link does.
    cardId: uuid('card_id').references(() => cards.id, { onDelete: 'set null' }),
    cryptoApprovedBy: uuid('crypto_approved_by').references(() => users.id, { onDelete: 'set null' }),
    cryptoApprovedAt: timestamp('crypto_approved_at', { withTimezone: true }),
    // How long each payment made here is held open before it lapses.
    ttlSeconds: integer('ttl_seconds').notNull().default(900),
    callbackUrl: text('callback_url'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uniq_payment_pages_public_id').on(t.publicId),
    index('idx_payment_pages_merchant').on(t.merchantId),
  ],
);

export const cryptoSources = pgTable('crypto_sources', {
  merchantId: uuid('merchant_id').primaryKey().references(() => merchants.id, { onDelete: 'cascade' }),
  wallets: jsonb('wallets').$type<unknown[]>().notNull().default([]),
  revision: uuid('revision').notNull().defaultRandom(),
  allowed: jsonb('allowed').$type<{iran:string[];international:string[]}>().notNull(),
  updatedBy: uuid('updated_by').notNull().references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cryptoDeposits = pgTable(
  'crypto_deposits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id').notNull().references(() => paymentPages.id),
    merchantId: uuid('merchant_id').notNull().references(() => merchants.id),
    source: text('source').notNull(),
    authorizedBy: uuid('authorized_by').references(() => users.id),
    walletSlot: smallint('wallet_slot').notNull(),
    asset: text('asset').notNull(),
    network: text('network').notNull(),
    tokenMaster: text('token_master'),
    address: text('address').notNull(),
    amountAtomic: numeric('amount_atomic', { precision: 78, scale: 0 }).notNull(),
    decimals: smallint('decimals').notNull(),
    netRial: bigint('net_rial', { mode: 'bigint' }).notNull(),
    grossRial: bigint('gross_rial', { mode: 'bigint' }).notNull(),
    rateRial: bigint('rate_rial', { mode: 'bigint' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    txid: text('txid').unique(),
    status: text('status').notNull().default('waiting'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewNote: text('review_note'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reserved: boolean('reserved').notNull().default(true),
  },
  (t) => [
    uniqueIndex('crypto_active_amount').on(t.network, t.asset, t.address, t.amountAtomic).where(sql`${t.reserved}`),
    index('crypto_deposits_shop').on(t.merchantId, t.createdAt.desc()),
  ],
);

export const paymentLinks = pgTable(
  'payment_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    publicId: text('public_id').notNull(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'restrict' }),
    orderRef: text('order_ref').notNull(),
    customerRef: text('customer_ref'),
    callbackUrl: text('callback_url'),
    // Set when a payer made this through a shop's standing payment page, rather than the shop
    // creating it for one person. Null for every link made the ordinary way.
    pageId: uuid('page_id').references(() => paymentPages.id, { onDelete: 'set null' }),
    baseAmountRial: bigint('base_amount_rial', { mode: 'bigint' }).notNull(),
    code: integer('code').notNull(),
    totalAmountRial: bigint('total_amount_rial', { mode: 'bigint' }).notNull(),
    status: paymentLinkStatusEnum('status').notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    viewedAt: timestamp('viewed_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    expiredAt: timestamp('expired_at', { withTimezone: true }),
    inboundSource: text('inbound_source'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uniq_payment_links_public_id').on(t.publicId),
    index('idx_payment_links_merchant_created').on(t.merchantId, t.createdAt),
    index('idx_payment_links_order_id').on(t.orderId),
    index('idx_payment_links_page_created').on(t.pageId, t.createdAt),
  ],
);

// One customer's trip through the Telegram bot, for one payment.
//
// The bot is a single bot that every shop shares, so what tells one payment from another is a token
// of its own, handed out when the payment is made and good for that payment alone. A shop therefore
// never gives up its own bot's token to be paid through here, and a token that leaks opens one
// payment that is already on its way to expiring rather than anything belonging to the shop.
//
// The chat is written down the first time the token is opened, and from then on only that chat may
// use it: the bot has to know where to send «پرداخت شد» without being told by whoever asks.
export const telegramSessions = pgTable(
  'telegram_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    token: text('token').notNull(),
    paymentLinkId: uuid('payment_link_id')
      .notNull()
      .references(() => paymentLinks.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    // Telegram's own ids outgrow a 32-bit integer, and a wrong chat id means a payment confirmed to
    // a stranger, so this is kept wide on purpose.
    chatId: bigint('chat_id', { mode: 'bigint' }),
    // The one message the bot keeps editing, rather than a new one for every tap.
    messageId: integer('message_id'),
    status: text('status').notNull().default('new'),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uniq_telegram_sessions_token').on(t.token),
    index('idx_telegram_sessions_link').on(t.paymentLinkId),
    index('idx_telegram_sessions_chat').on(t.chatId),
  ],
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    paymentLinkId: text('payment_link_id'),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    event: text('event').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uniq_crypto_paid_event').on(t.orderId).where(sql`${t.event}='order.paid' AND ${t.payload}->'data'->>'inbound_source'='crypto'`),
    uniqueIndex('uniq_events_id').on(t.id),
    index('idx_events_merchant_created').on(t.merchantId, t.createdAt),
    index('idx_events_payment_link_id').on(t.paymentLinkId, t.createdAt),
  ],
);

export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'restrict' }),
    endpointId: uuid('endpoint_id').references(() => webhookEndpoints.id, { onDelete: 'set null' }),
    targetUrl: text('target_url'),
    event: text('event').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: webhookDeliveryStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    responseCode: integer('response_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_webhook_deliveries_event_endpoint_status').on(t.eventId, t.endpointId, t.status),
    uniqueIndex('uniq_webhook_deliveries_event_endpoint')
      .on(t.eventId, t.endpointId)
      .where(sql`${t.eventId} IS NOT NULL AND ${t.endpointId} IS NOT NULL`),
  ],
);

export const auditLog = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  before: jsonb('before').$type<Record<string, unknown> | null>(),
  after: jsonb('after').$type<Record<string, unknown> | null>(),
  ip: text('ip'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const bankPackages = pgTable('bank_packages', {
  id: uuid('id').defaultRandom().primaryKey(),
  bankCode: text('bank_code').notNull(),
  packageName: text('package_name').notNull().unique(),
  appNameFa: text('app_name_fa').notNull(),
  verified: boolean('verified').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const appReleases = pgTable('app_releases', {
  id: uuid('id').defaultRandom().primaryKey(),
  versionCode: integer('version_code').notNull().unique(),
  versionName: text('version_name').notNull(),
  minSupportedVersionCode: integer('min_supported_version_code').notNull().default(1),
  force: boolean('force').notNull().default(false),
  notes: text('notes').notNull().default(''),
  sha256: text('sha256').notNull(),
  fileSizeBytes: bigint('file_size_bytes', { mode: 'bigint' }).notNull(),
  storageFilename: text('storage_filename').notNull(),
  active: boolean('active').notNull().default(true),
  publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const alerts = pgTable(
  'alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id').references(() => merchants.id, { onDelete: 'cascade' }),
    rule: text('rule').notNull(),
    severity: text('severity').notNull().default('warning'),
    entityId: text('entity_id'),
    dedupeKey: text('dedupe_key').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_alerts_dedupe_created').on(t.dedupeKey, t.createdAt),
    index('idx_alerts_unread_created').on(t.readAt, t.createdAt),
  ],
);

export const merchantBrands = pgTable('merchant_brands', {
  merchantId: uuid('merchant_id')
    .primaryKey()
    .references(() => merchants.id, { onDelete: 'cascade' }),
  logoUrl: text('logo_url'),
  accentColor: text('accent_color').notNull().default('#0055FF'),
  bgColor: text('bg_color'),
  radius: brandRadiusEnum('radius').notNull().default('lg'),
  fontScale: numeric('font_scale', { precision: 3, scale: 2 }).notNull().default('1.00'),
  logoPosition: brandLogoPositionEnum('logo_position').notNull().default('top'),
  instructionsText: text('instructions_text'),
  successText: text('success_text'),
  showPoweredBy: boolean('show_powered_by').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const senderWhitelistProposals = pgTable(
  'sender_whitelist_proposals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => merchants.id, { onDelete: 'cascade' }),
    inboundId: uuid('inbound_id').references(() => inboundMessages.id, { onDelete: 'set null' }),
    bankCode: text('bank_code').notNull(),
    sender: text('sender').notNull(),
    note: text('note'),
    status: senderProposalStatusEnum('status').notNull().default('pending'),
    proposedByUserId: uuid('proposed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_sender_proposals_status_created').on(t.status, t.createdAt),
    index('idx_sender_proposals_merchant_created').on(t.merchantId, t.createdAt),
  ],
);
