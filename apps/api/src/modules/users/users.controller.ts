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
import { inviteUserSchema, updateUserRoleSchema } from '@resid/shared';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { InviteUserDto, UpdateUserRoleDto } from './users.dto';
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
