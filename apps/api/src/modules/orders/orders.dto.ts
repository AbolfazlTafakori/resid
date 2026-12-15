import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type CreateOrderInput, paginationQuerySchema } from '@resid/shared';
import { z } from 'zod';

export const ordersSummaryQuerySchema = z.object({
  merchant_id: z.uuid().optional(),
});
export type OrdersSummaryQueryInput = z.infer<typeof ordersSummaryQuerySchema>;

export const ordersQuerySchema = paginationQuerySchema.extend({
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
export type OrdersQueryInput = z.infer<typeof ordersQuerySchema>;

export class OrdersQueryDto implements OrdersQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ enum: ['pending', 'paid', 'paid_review', 'expired', 'cooling', 'cancelled', 'reversed'] })
  status?: 'pending' | 'paid' | 'paid_review' | 'expired' | 'cooling' | 'cancelled';
  @ApiPropertyOptional()
  card_id?: string;
  @ApiPropertyOptional()
  amount_rial?: number;
  @ApiPropertyOptional()
  min_amount_rial?: number;
  @ApiPropertyOptional()
  max_amount_rial?: number;
  @ApiPropertyOptional()
  search?: string;
  @ApiPropertyOptional()
  from?: string;
  @ApiPropertyOptional()
  to?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateOrderDto implements CreateOrderInput {
  @ApiProperty({ example: 'INV-1001' })
  merchant_order_ref!: string;

  @ApiProperty({ example: 10000 })
  base_amount_rial!: number;

  @ApiPropertyOptional({ format: 'uuid' })
  card_id?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  metadata?: Record<string, unknown>;
}

export class CreateOrderResponseDto {
  @ApiProperty({ format: 'uuid' })
  order_id!: string;

  @ApiProperty({ example: 10045 })
  total_amount_rial!: number;

  @ApiProperty({ example: 45 })
  code!: number;

  @ApiProperty()
  expires_at!: string;

  @ApiProperty({ example: '6037-99**-****-1234' })
  card_number_masked!: string;
}
