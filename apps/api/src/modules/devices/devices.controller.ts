import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import {
  createDevicePairingSchema,
  heartbeatDeviceSchema,
  pairDeviceSchema,
} from '@resid/shared';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentDevice,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { DeviceHmacGuard } from '../../common/guards/device-hmac.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, DeviceAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  CreateDevicePairingDto,
  DeviceMerchantDto,
  DevicesQueryDto,
  devicesQuerySchema,
  HeartbeatDeviceDto,
  PairDeviceDto,
} from './devices.dto';
import { DevicesService } from './devices.service';

@Controller('v1')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post('device/pair')
  @HttpCode(HttpStatus.OK)
  @ApiTags('device')
  @ApiOperation({ summary: 'Pair an Android relay device using a one-time pairing code' })
  async pair(
    @Body(new ZodValidationPipe(pairDeviceSchema)) body: PairDeviceDto,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.pair(body, ip);
  }

  @Post('device/heartbeat')
  @HttpCode(HttpStatus.OK)
  @UseGuards(DeviceHmacGuard)
  @ApiTags('device')
  @ApiSecurity('device-hmac')
  @ApiOperation({ summary: 'Report device telemetry and refresh allowed notification packages' })
  async heartbeat(
    @CurrentDevice() device: DeviceAuthContext,
    @Body(new ZodValidationPipe(heartbeatDeviceSchema)) body: HeartbeatDeviceDto,
  ) {
    return this.devicesService.heartbeat(device, body);
  }

  @Get('device/config')
  @UseGuards(DeviceHmacGuard)
  @ApiTags('device')
  @ApiSecurity('device-hmac')
  @ApiOperation({ summary: 'Fetch active device configuration and allowed packages' })
  getConfig(@CurrentDevice() device: DeviceAuthContext) {
    return this.devicesService.getConfig(device);
  }

  @Post('device/rotate-secret')
  @HttpCode(HttpStatus.OK)
  @UseGuards(DeviceHmacGuard)
  @ApiTags('device')
  @ApiSecurity('device-hmac')
  @ApiOperation({ summary: 'Rotate authenticated device HMAC secret without re-pairing' })
  async rotateDeviceSecret(
    @CurrentDevice() device: DeviceAuthContext,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.rotateDeviceSecret(device, ip);
  }

  @Get('admin/devices')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List devices and health telemetry across accessible merchants' })
  async listAll(
    @CurrentAdmin() admin: AdminAuthContext,
    @Query(new ZodValidationPipe(devicesQuerySchema)) query: DevicesQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.devicesService.list(admin, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        [
          'id',
          'merchant_id',
          'label',
          'status',
          'health_status',
          'battery',
          'network',
          'notif_access',
          'last_heartbeat_at',
        ],
        result.items.map((d) => [
          d.id,
          d.merchant_id,
          d.label,
          d.status,
          d.health_status,
          d.battery ?? '',
          d.network ?? '',
          d.notif_access,
          d.last_heartbeat_at ?? '',
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="devices.csv"');
      return csv;
    }
    return result;
  }

  @Get('admin/merchants/:merchantId/devices')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List devices for a specific merchant' })
  async listForMerchant(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query(new ZodValidationPipe(devicesQuerySchema)) query: DevicesQueryDto,
  ) {
    return this.devicesService.list(admin, query, merchantId);
  }

  @Post('admin/merchants/:merchantId/devices')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Create a pending device and issue an expiring pairing code' })
  async createPairing(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createDevicePairingSchema)) body: CreateDevicePairingDto,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.createPairing(admin, merchantId, body, ip);
  }

  @Post('admin/devices/:id/disable')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Disable a paired device' })
  async disable(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.setStatus(admin, id, 'disabled', ip);
  }

  @Post('admin/devices/:id/enable')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Re-enable a disabled device' })
  async enable(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.setStatus(admin, id, 'active', ip);
  }

  @Post('admin/devices/:id/re-pair')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Reset device credentials and issue a fresh 8-digit pairing code' })
  async rePair(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.rePair(admin, id, ip);
  }

  @Get('admin/devices/:id/diagnostics')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Export diagnostic JSON bundle for a device including recent events' })
  async getDiagnosticBundle(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devicesService.getDiagnosticBundle(admin, id);
  }

  @Get('admin/devices/:id/merchants')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List the merchants this phone relays for' })
  async listDeviceMerchants(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devicesService.listMerchants(admin, id);
  }

  @Post('admin/devices/:id/merchants')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Also relay this phone for another merchant' })
  async addDeviceMerchant(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DeviceMerchantDto,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.addMerchant(admin, id, body.merchant_id, ip);
  }

  @Delete('admin/devices/:id/merchants/:merchantId')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Stop relaying this phone for a merchant' })
  async removeDeviceMerchant(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.removeMerchant(admin, id, merchantId, ip);
  }

  @Post('admin/devices/:id/dev-override/rotate')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/devices')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Rotate 32-char owner developer HTTP override code and reset flag' })
  async rotateDevOverrideCode(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.devicesService.rotateDevOverrideCode(admin, id, ip);
  }
}
