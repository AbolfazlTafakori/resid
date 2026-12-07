import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreateMerchantInput,
  type MerchantSettings,
  paginationQuerySchema,
  type UpdateMerchantInput,
} from '@resid/shared';
import { z } from 'zod';

export const merchantsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'suspended']).optional(),
  search: z.string().trim().max(120).optional(),
});
export type MerchantsQueryInput = z.infer<typeof merchantsQuerySchema>;

export class MerchantsQueryDto implements MerchantsQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional({ enum: ['active', 'suspended'] })
  status?: 'active' | 'suspended';
  @ApiPropertyOptional()
  search?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateMerchantDto implements CreateMerchantInput {
  @ApiProperty({ example: 'فروشگاه نمونه' })
  name!: string;

  @ApiProperty({ example: 'sample-shop' })
  slug!: string;

  @ApiPropertyOptional({ nullable: true, example: 'https://shop.ir/webhooks/resid' })
  webhook_url?: string | null;

  @ApiPropertyOptional()
  settings?: MerchantSettings;
}

export class UpdateMerchantDto implements UpdateMerchantInput {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ enum: ['active', 'suspended'] })
  status?: 'active' | 'suspended';

  @ApiPropertyOptional({ nullable: true })
  webhook_url?: string | null;

  @ApiPropertyOptional()
  rotate_webhook_secret?: boolean;

  @ApiPropertyOptional()
  settings?: MerchantSettings;
}

export class UpdateMerchantSettingsDto implements MerchantSettings {
  @ApiPropertyOptional({ example: 60 })
  rateLimitPerMin?: number;

  @ApiPropertyOptional({ example: 15 })
  orderTtlMinutes?: number;

  @ApiPropertyOptional({ example: 45 })
  cooldownMinutes?: number;

  @ApiPropertyOptional({ type: [String] })
  allowedNotificationPackages?: string[];
}
