import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  InviteMerchantAccountInput,
  InviteUserInput,
  MerchantRole,
  UpdateUserRoleInput,
} from '@resid/shared';

export class InviteUserDto implements InviteUserInput {
  @ApiProperty({ example: 'operator@shop.ir' })
  email!: string;

  @ApiProperty({ example: 'TempPass1234!' })
  password!: string;

  @ApiProperty({ enum: ['owner', 'admin', 'support'] })
  role!: MerchantRole;
}

export class InviteMerchantAccountDto implements InviteMerchantAccountInput {
  @ApiProperty({ example: 'merchant@shop.ir' })
  email!: string;

  @ApiPropertyOptional({ enum: ['owner', 'admin', 'support'], default: 'owner' })
  role!: MerchantRole;
}

export class UpdateUserRoleDto implements UpdateUserRoleInput {
  @ApiProperty({ enum: ['owner', 'admin', 'support'] })
  role!: MerchantRole;
}
