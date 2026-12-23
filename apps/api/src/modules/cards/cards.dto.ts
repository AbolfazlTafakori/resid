import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreateCardInput,
  paginationQuerySchema,
  type UpdateCardInput,
} from '@resid/shared';
import { z } from 'zod';

export const cardsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'inactive']).optional(),
});
export type CardsQueryInput = z.infer<typeof cardsQuerySchema>;

export class CardsQueryDto implements CardsQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  status?: 'active' | 'inactive';
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateCardDto implements CreateCardInput {
  @ApiProperty({ example: 'melli' })
  bank_code!: string;

  @ApiProperty({ example: '6037-99**-****-1234' })
  card_number_masked!: string;

  @ApiProperty({ example: 'IR060170000000100324200001' })
  sheba!: string;

  @ApiPropertyOptional({ example: '1234567890', nullable: true, type: String })
  account_number?: string | null;

  @ApiProperty({ example: 'فروشگاه نمونه' })
  owner_name!: string;

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  status?: 'active' | 'inactive';
}

export class UpdateCardDto implements UpdateCardInput {
  @ApiPropertyOptional()
  bank_code?: string;

  @ApiPropertyOptional()
  card_number_masked?: string;

  @ApiPropertyOptional()
  sheba?: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  account_number?: string | null;

  @ApiPropertyOptional()
  owner_name?: string;

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  status?: 'active' | 'inactive';
}
