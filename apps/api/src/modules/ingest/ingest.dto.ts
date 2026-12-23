import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type IngestMessageInput,
  paginationQuerySchema,
  type TransactionKind,
  TRANSACTION_KIND_CODES,
} from '@resid/shared';
import { z } from 'zod';

export const inboundQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  match_status: z.enum(['new', 'matched', 'unmatched', 'ignored', 'invalid', 'reversed']).optional(),
  source: z.enum(['sms', 'notification']).optional(),
  search: z.string().trim().max(128).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});
export type InboundQueryInput = z.infer<typeof inboundQuerySchema>;

export class InboundQueryDto implements InboundQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ enum: ['new', 'matched', 'unmatched', 'ignored', 'invalid', 'reversed'] })
  match_status?: 'new' | 'matched' | 'unmatched' | 'ignored' | 'invalid' | 'reversed';
  @ApiPropertyOptional({ enum: ['sms', 'notification'] })
  source?: 'sms' | 'notification';
  @ApiPropertyOptional()
  search?: string;
  @ApiPropertyOptional()
  from?: string;
  @ApiPropertyOptional()
  to?: string;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class IngestMessageDto implements IngestMessageInput {
  @ApiProperty({ enum: ['sms', 'notification'] })
  source!: 'sms' | 'notification';

  @ApiProperty({ example: 'BankMelli' })
  sender!: string;

  @ApiPropertyOptional({ nullable: true, example: null })
  package_name?: string | null;

  @ApiProperty({ example: 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: 10,045 ریال' })
  body!: string;

  @ApiProperty({ example: '2026-12-06T07:00:00.000Z' })
  bank_ts!: string;
}

export class IngestResponseDto {
  @ApiProperty()
  accepted!: boolean;
  @ApiProperty()
  dedupe!: boolean;
  @ApiProperty()
  match!: boolean;
  @ApiProperty({ format: 'uuid' })
  inbound_id!: string;
  @ApiProperty({ enum: ['new', 'matched', 'unmatched', 'ignored', 'invalid', 'reversed'] })
  match_status!: string;
  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  order_id!: string | null;
  @ApiPropertyOptional({ enum: ['paid', 'paid_review'], nullable: true })
  order_status?: 'paid' | 'paid_review';
  @ApiPropertyOptional({ nullable: true, example: 'UNTRUSTED_SENDER' })
  failure_reason?: string | null;
  @ApiPropertyOptional({ enum: TRANSACTION_KIND_CODES, nullable: true })
  transaction_kind?: TransactionKind | null;
}
