import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreatePaymentLinkInput,
  paginationQuerySchema,
} from '@resid/shared';
import { z } from 'zod';

export const paymentLinksQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'paid', 'expired', 'cancelled']).optional(),
  search: z.string().trim().max(128).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type PaymentLinksQueryInput = z.infer<typeof paymentLinksQuerySchema>;

export const publicPollQuerySchema = z.object({
  after: z.string().trim().max(64).optional(),
  wait_ms: z.coerce.number().int().min(100).max(25_000).optional(),
});
export type PublicPollQueryInput = z.infer<typeof publicPollQuerySchema>;

export class CreatePaymentLinkDto implements CreatePaymentLinkInput {
  @ApiProperty({ example: 10000 })
  base_amount_rial!: number;

  @ApiPropertyOptional({ example: 'TG-INV-2041' })
  order_ref?: string;

  @ApiPropertyOptional({ example: 'https://shop.example.ir/paid' })
  callback_url?: string;

  @ApiPropertyOptional({ example: 'tg_user_918273' })
  customer_ref?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 900, minimum: 60, maximum: 3600, default: 900 })
  ttl_seconds!: number;

  @ApiPropertyOptional({ format: 'uuid' })
  card_id?: string;
}

export class CreatePaymentLinkResponseDto {
  @ApiProperty({ example: 'K9vP2mNxQ8rT4wYb7cJd3fGh' })
  id!: string;

  @ApiProperty({ example: 'https://pay.resid.ir/p/K9vP2mNxQ8rT4wYb7cJd3fGh' })
  url!: string;

  @ApiProperty({ format: 'uuid' })
  order_id!: string;

  @ApiProperty({ example: 'TG-INV-2041' })
  order_ref!: string;

  @ApiProperty({ example: 10000 })
  base_amount_rial!: number;

  @ApiProperty({ example: 10182 })
  total_amount_rial!: number;

  @ApiProperty({ example: 182 })
  code!: number;

  @ApiProperty()
  expires_at!: string;

  @ApiProperty({ example: '6037-99**-****-1234' })
  card_number_masked!: string;
}

export class PaymentLinksQueryDto implements PaymentLinksQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ enum: ['pending', 'paid', 'expired', 'cancelled'] })
  status?: 'pending' | 'paid' | 'expired' | 'cancelled';
  @ApiPropertyOptional()
  search?: string;
  @ApiPropertyOptional()
  from?: string;
  @ApiPropertyOptional()
  to?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}
