import { paginationQuerySchema, PAYMENT_LINK_EVENTS } from '@resid/shared';
import { z } from 'zod';

export const portalOrdersQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'paid', 'paid_review', 'expired', 'cooling', 'cancelled', 'reversed']).optional(),
  card_id: z.uuid().optional(),
  amount_rial: z.coerce.number().int().positive().optional(),
  min_amount_rial: z.coerce.number().int().nonnegative().optional(),
  max_amount_rial: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(128).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type PortalOrdersQuery = z.infer<typeof portalOrdersQuerySchema>;

export const portalInboundQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  match_status: z.enum(['new', 'matched', 'unmatched', 'ignored', 'invalid']).optional(),
  source: z.enum(['sms', 'notification']).optional(),
  search: z.string().trim().max(128).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type PortalInboundQuery = z.infer<typeof portalInboundQuerySchema>;

export const portalUnmatchedQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  include_invalid: z
    .string()
    .optional()
    .transform((val) => val !== 'false'),
});
export type PortalUnmatchedQuery = z.infer<typeof portalUnmatchedQuerySchema>;

export const portalCardsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'inactive']).optional(),
});
export type PortalCardsQuery = z.infer<typeof portalCardsQuerySchema>;

export const portalDevicesQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'active', 'disabled']).optional(),
});
export type PortalDevicesQuery = z.infer<typeof portalDevicesQuerySchema>;

export const portalWebhooksQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'sent', 'failed']).optional(),
  event: z.string().trim().max(64).optional(),
  event_id: z.uuid().optional(),
  payment_link_id: z.string().trim().max(64).optional(),
});
export type PortalWebhooksQuery = z.infer<typeof portalWebhooksQuerySchema>;

export const portalEventsQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  payment_link_id: z.string().trim().max(64).optional(),
  order_id: z.uuid().optional(),
  event: z.enum(PAYMENT_LINK_EVENTS).optional(),
});
export type PortalEventsQuery = z.infer<typeof portalEventsQuerySchema>;

export const devOverrideToggleSchema = z.object({
  enabled: z.boolean(),
});
export type DevOverrideToggleInput = z.infer<typeof devOverrideToggleSchema>;
