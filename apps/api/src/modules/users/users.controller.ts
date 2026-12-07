import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { inviteMerchantAccountSchema, inviteUserSchema, updateUserRoleSchema } from '@resid/shared';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { InviteMerchantAccountDto, InviteUserDto, UpdateUserRoleDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('admin/users')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/merchants/:merchantId/users')
@UseGuards(AdminJwtGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List users belonging to a merchant' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.usersService.list(admin, merchantId);
  }

  @Post()
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Invite or assign a user role on a merchant' })
  async invite(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(inviteUserSchema)) body: InviteUserDto,
    @ClientIp() ip: string,
  ) {
    return this.usersService.invite(admin, merchantId, body, ip);
  }

  @Post('merchant-account')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Invite a self-service merchant account (returns single-use temporary password)' })
  async inviteMerchantAccount(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(inviteMerchantAccountSchema)) body: InviteMerchantAccountDto,
    @ClientIp() ip: string,
  ) {
    return this.usersService.inviteMerchantAccount(admin, merchantId, body, ip);
  }

  @Post(':userId/reset-password')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Generate a fresh temporary password and force password reset' })
  async resetPassword(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @ClientIp() ip: string,
  ) {
    return this.usersService.resetMerchantUserPassword(admin, merchantId, userId, ip);
  }

  @Post(':userId/disable')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Disable a merchant portal user and revoke sessions' })
  async disable(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @ClientIp() ip: string,
  ) {
    return this.usersService.setMerchantUserStatus(admin, merchantId, userId, 'disabled', ip);
  }

  @Post(':userId/enable')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Re-enable a merchant portal user' })
  async enable(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @ClientIp() ip: string,
  ) {
    return this.usersService.setMerchantUserStatus(admin, merchantId, userId, 'active', ip);
  }

  @Patch(':userId')
  @Roles('owner')
  @ApiOperation({ summary: 'Update a user role on a merchant' })
  async updateRole(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(updateUserRoleSchema)) body: UpdateUserRoleDto,
    @ClientIp() ip: string,
  ) {
    return this.usersService.updateRole(admin, merchantId, userId, body, ip);
  }

  @Delete(':userId')
  @Roles('owner')
  @ApiOperation({ summary: 'Remove a user from a merchant' })
  async remove(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @ClientIp() ip: string,
  ) {
    return this.usersService.remove(admin, merchantId, userId, ip);
  }
}
