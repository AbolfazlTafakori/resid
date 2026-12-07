import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreateWebhookEndpointInput,
  PAYMENT_LINK_EVENTS,
  paginationQuerySchema,
  type UpdateWebhookEndpointInput,
} from '@resid/shared';
import { z } from 'zod';

export const webhooksQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'sent', 'failed']).optional(),
  event: z.string().trim().max(64).optional(),
  event_id: z.uuid().optional(),
  payment_link_id: z.string().trim().max(64).optional(),
});
export type WebhooksQueryInput = z.infer<typeof webhooksQuerySchema>;

export const adminEndpointQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
});
export type AdminEndpointQueryInput = z.infer<typeof adminEndpointQuerySchema>;

export const adminCreateWebhookEndpointSchema = z.object({
  merchant_id: z.uuid().optional(),
  url: z.url().refine((v) => v.startsWith('http://') || v.startsWith('https://')),
  events: z.array(z.enum(PAYMENT_LINK_EVENTS)).max(20).optional().default([]),
  description: z.string().trim().max(255).optional(),
  active: z.boolean().optional().default(true),
});

export const eventsQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  payment_link_id: z.string().trim().max(64).optional(),
  order_id: z.uuid().optional(),
  event: z.string().trim().max(64).optional(),
});
export type EventsQueryInput = z.infer<typeof eventsQuerySchema>;

export class WebhooksQueryDto implements WebhooksQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ enum: ['pending', 'sent', 'failed'] })
  status?: 'pending' | 'sent' | 'failed';
  @ApiPropertyOptional()
  event?: string;
  @ApiPropertyOptional()
  event_id?: string;
  @ApiPropertyOptional()
  payment_link_id?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateWebhookEndpointDto implements CreateWebhookEndpointInput {
  @ApiProperty({ example: 'https://bot.example.ir/webhooks/resid' })
  url!: string;

  @ApiPropertyOptional({ example: ['payment_link.paid', 'payment_link.expired'] })
  events!: Array<(typeof PAYMENT_LINK_EVENTS)[number]>;

  @ApiPropertyOptional({ example: 'Telegram Shop Bot' })
  description?: string;

  @ApiPropertyOptional({ default: true })
  active!: boolean;
}

export class UpdateWebhookEndpointDto implements UpdateWebhookEndpointInput {
  @ApiPropertyOptional()
  url?: string;
  @ApiPropertyOptional()
  events?: Array<(typeof PAYMENT_LINK_EVENTS)[number]>;
  @ApiPropertyOptional({ nullable: true })
  description?: string | null;
  @ApiPropertyOptional()
  active?: boolean;
  @ApiPropertyOptional()
  rotate_secret?: boolean;
}
