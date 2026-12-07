import { ApiPropertyOptional } from '@nestjs/swagger';
import { paginationQuerySchema } from '@resid/shared';
import { z } from 'zod';

export const auditQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  actor_user_id: z.uuid().optional(),
  entity: z.string().trim().min(1).optional(),
  action: z.string().trim().min(1).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});

export type AuditQueryInput = z.infer<typeof auditQuerySchema>;

export class AuditQueryDto implements AuditQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;

  @ApiPropertyOptional({ default: 25 })
  limit!: number;

  @ApiPropertyOptional()
  merchant_id?: string;

  @ApiPropertyOptional()
  actor_user_id?: string;

  @ApiPropertyOptional()
  entity?: string;

  @ApiPropertyOptional()
  action?: string;

  @ApiPropertyOptional()
  from?: string;

  @ApiPropertyOptional()
  to?: string;

  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}
