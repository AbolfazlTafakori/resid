import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ChangePasswordInput, LoginInput, VerifyTotpInput } from '@resid/shared';

export class LoginDto implements LoginInput {
  @ApiProperty({ example: 'admin@resid.local' })
  email!: string;

  @ApiProperty({ example: 'StrongPass123!' })
  password!: string;

  @ApiPropertyOptional({ example: '123456' })
  totp_code?: string;

  @ApiPropertyOptional({ default: false })
  remember_me!: boolean;
}

export class VerifyTotpDto implements VerifyTotpInput {
  @ApiProperty({ example: '123456' })
  code!: string;
}

export class ChangePasswordDto implements ChangePasswordInput {
  @ApiProperty()
  current_password!: string;

  @ApiProperty({ minLength: 10 })
  new_password!: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional()
  refresh_token?: string;
}
