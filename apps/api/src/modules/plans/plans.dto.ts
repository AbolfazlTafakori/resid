import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  AssignMerchantPlanInput,
  CreatePlanInput,
  UpdatePlanInput,
} from '@resid/shared';
import { paginationQuerySchema } from '@resid/shared';
import { z } from 'zod';

export const settlementQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type SettlementQueryInput = z.infer<typeof settlementQuerySchema>;

export class SettlementQueryDto implements SettlementQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional()
  from?: string;
  @ApiPropertyOptional()
  to?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreatePlanDto implements CreatePlanInput {
  @ApiProperty({ example: 'pro' })
  name!: string;
  @ApiProperty({ example: 'حرفه‌ای پلاس' })
  display_name_fa!: string;
  @ApiProperty({ example: 1.25 })
  fee_percent!: number;
  @ApiProperty({ example: 1000 })
  min_amount_rial!: number;
  @ApiProperty({ example: 500000000 })
  max_amount_rial!: number;
  @ApiPropertyOptional({ nullable: true, example: 10000000 })
  auto_confirm_limit_rial?: number | null;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  features!: Record<string, unknown>;
  @ApiPropertyOptional({ default: true })
  active!: boolean;
}

export class UpdatePlanDto implements UpdatePlanInput {
  @ApiPropertyOptional()
  display_name_fa?: string;
  @ApiPropertyOptional()
  fee_percent?: number;
  @ApiPropertyOptional()
  min_amount_rial?: number;
  @ApiPropertyOptional()
  max_amount_rial?: number;
  @ApiPropertyOptional({ nullable: true })
  auto_confirm_limit_rial?: number | null;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  features?: Record<string, unknown>;
  @ApiPropertyOptional()
  active?: boolean;
}

export class AssignMerchantPlanDto implements AssignMerchantPlanInput {
  @ApiProperty({ nullable: true })
  plan_id!: string | null;
}
