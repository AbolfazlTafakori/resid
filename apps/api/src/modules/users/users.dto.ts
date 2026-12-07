import { ApiProperty } from '@nestjs/swagger';
import type { InviteUserInput, MerchantRole, UpdateUserRoleInput } from '@resid/shared';

export class InviteUserDto implements InviteUserInput {
  @ApiProperty({ example: 'operator@shop.ir' })
  email!: string;

  @ApiProperty({ example: 'TempPass1234!' })
  password!: string;

  @ApiProperty({ enum: ['owner', 'admin', 'support'] })
  role!: MerchantRole;
}

export class UpdateUserRoleDto implements UpdateUserRoleInput {
  @ApiProperty({ enum: ['owner', 'admin', 'support'] })
  role!: MerchantRole;
}
