import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePaymentPageDto {
  @ApiProperty({ example: 'پرداخت به فروشگاه نمونه' })
  title!: string;

  @ApiPropertyOptional({ example: 'مبلغ فاکتور خود را وارد کنید' })
  note?: string;

  @ApiPropertyOptional({ example: 10000, description: 'Least the page will take, in Rial' })
  min_amount_rial?: number;

  @ApiPropertyOptional({ example: 50000000, description: 'Most the page will take, in Rial' })
  max_amount_rial?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  card_id?: string;

  @ApiPropertyOptional({ example: 900, default: 900 })
  ttl_seconds?: number;

  @ApiPropertyOptional({ example: 'https://shop.example.ir/thanks' })
  callback_url?: string;
}

export class StartPaymentDto {
  @ApiProperty({ example: 250000, description: 'What the shop is to receive, in Rial' })
  amount_rial!: number;
}
