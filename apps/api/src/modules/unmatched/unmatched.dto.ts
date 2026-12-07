import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type ConfirmUnmatchedInput,
  type IgnoreUnmatchedInput,
  paginationQuerySchema,
} from '@resid/shared';
import { z } from 'zod';

export const unmatchedQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  include_invalid: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});
export type UnmatchedQueryInput = z.infer<typeof unmatchedQuerySchema>;

export class UnmatchedQueryDto implements UnmatchedQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ default: true })
  include_invalid!: boolean;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class ConfirmUnmatchedDto implements ConfirmUnmatchedInput {
  @ApiProperty({ format: 'uuid' })
  order_id!: string;
}

export class IgnoreUnmatchedDto implements IgnoreUnmatchedInput {
  @ApiPropertyOptional({ maxLength: 255 })
  reason?: string;
}
