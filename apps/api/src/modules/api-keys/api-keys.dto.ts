import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CreateApiKeyInput } from '@resid/shared';

export class CreateApiKeyDto implements CreateApiKeyInput {
  @ApiProperty({ type: [String], example: ['orders:read', 'orders:write'] })
  scopes!: string[];

  @ApiPropertyOptional({ nullable: true })
  expires_at?: string | null;
}
