import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type AddBankPatternSampleInput,
  type BankPatternFields,
  type CreateBankPatternInput,
  type CreateBankSenderInput,
  paginationQuerySchema,
  type TestBankPatternInput,
  type UpdateBankPatternInput,
} from '@resid/shared';
import { z } from 'zod';

export const bankPatternsQuerySchema = paginationQuerySchema.extend({
  bank_code: z.string().trim().optional(),
  active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type BankPatternsQueryInput = z.infer<typeof bankPatternsQuerySchema>;

export class BankPatternsQueryDto implements BankPatternsQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  bank_code?: string;
  @ApiPropertyOptional({ type: Boolean })
  active?: boolean;
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateBankPatternDto implements CreateBankPatternInput {
  @ApiProperty({ example: 'melli' })
  bank_code!: string;

  @ApiProperty({ example: 10 })
  priority!: number;

  @ApiProperty()
  regex!: string;

  @ApiProperty({
    example: {
      amountGroup: 2,
      unitGroup: 3,
      cardLast4Group: 1,
      amountUnit: 'rial',
      creditKeywords: ['واریز', 'انتقال به کارت'],
      debitKeywords: ['برداشت', 'انتقال از'],
    },
  })
  fields!: BankPatternFields;

  @ApiProperty({ default: true })
  active!: boolean;
}

export class UpdateBankPatternDto implements UpdateBankPatternInput {
  @ApiPropertyOptional()
  bank_code?: string;
  @ApiPropertyOptional()
  priority?: number;
  @ApiPropertyOptional()
  regex?: string;
  @ApiPropertyOptional()
  fields?: BankPatternFields;
  @ApiPropertyOptional()
  active?: boolean;
}

export class TestBankPatternDto implements TestBankPatternInput {
  @ApiProperty()
  regex!: string;

  @ApiProperty()
  fields!: BankPatternFields;

  @ApiProperty({ example: 'بانک ملی ایران\nانتقال به کارت *1234\nمبلغ: ۱۰,۰۴۵ ریال' })
  sample_text!: string;

  @ApiPropertyOptional({ example: 'melli' })
  bank_code?: string;
}

export class CreateBankSenderDto implements CreateBankSenderInput {
  @ApiProperty({ example: 'melli' })
  bank_code!: string;

  @ApiProperty({ example: 'BankMelli' })
  sender!: string;
}

export class AddBankPatternSampleDto implements AddBankPatternSampleInput {
  @ApiProperty({ example: 'بانک ملی ایران\nواریز مبلغ 10,045 ریال\nکارت *1234' })
  sample_text!: string;
}
