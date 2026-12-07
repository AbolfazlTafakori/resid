import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import {
  ERROR_CODES,
  publishAppReleaseSchema,
  type UpdateAppReleaseInput,
  updateAppReleaseSchema,
} from '@resid/shared';
import type { Response } from 'express';
import {
  ClientIp,
  CurrentAdmin,
  CurrentDevice,
  Roles,
} from '../../common/decorators/auth.decorators';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { DeviceHmacGuard } from '../../common/guards/device-hmac.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type {
  AdminAuthContext,
  AuthenticatedRequest,
  DeviceAuthContext,
} from '../../common/types/auth.types';
import { AppReleasesService } from './app-releases.service';

const MAX_APK_BYTES = 80 * 1024 * 1024;

async function readBoundedUploadBuffer(req: AuthenticatedRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    total += buf.length;
    if (total > MAX_APK_BYTES) {
      throw new AppProblemException({
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'APK Too Large',
        detail: `APK exceeds maximum ${MAX_APK_BYTES} byte limit`,
      });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function extractMultipartParts(
  rawBuffer: Buffer,
  boundary: string,
): { fields: Record<string, string>; apkBuffer: Buffer | null } {
  const boundaryBuf = Buffer.from(`--${boundary}`, 'latin1');
  const headerSep = Buffer.from('\r\n\r\n', 'latin1');
  const fields: Record<string, string> = {};
  let apkBuffer: Buffer | null = null;
  let pos = rawBuffer.indexOf(boundaryBuf);

  while (pos !== -1) {
    pos += boundaryBuf.length;
    if (rawBuffer.subarray(pos, pos + 2).equals(Buffer.from('--', 'latin1'))) break;
    if (rawBuffer.subarray(pos, pos + 2).equals(Buffer.from('\r\n', 'latin1'))) pos += 2;
    const headerEnd = rawBuffer.indexOf(headerSep, pos);
    if (headerEnd === -1) break;

    const headerStr = rawBuffer.subarray(pos, headerEnd).toString('utf8');
    const bodyStart = headerEnd + 4;
    const nextBoundary = rawBuffer.indexOf(boundaryBuf, bodyStart);
    if (nextBoundary === -1) break;

    let bodyEnd = nextBoundary;
    if (bodyEnd >= 2 && rawBuffer[bodyEnd - 2] === 13 && rawBuffer[bodyEnd - 1] === 10) {
      bodyEnd -= 2;
    }
    const fieldName = /name="([^"]+)"/i.exec(headerStr)?.[1];
    const partBuf = rawBuffer.subarray(bodyStart, bodyEnd);
    if (fieldName === 'apk') {
      apkBuffer = Buffer.from(partBuf);
    } else if (fieldName) {
      fields[fieldName] = partBuf.toString('utf8');
    }
    pos = nextBoundary;
  }
  return { fields, apkBuffer };
}

async function readMultipartApkUpload(req: AuthenticatedRequest): Promise<{
  fields: Record<string, string>;
  apkBuffer: Buffer;
}> {
  const contentType = req.header('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Multipart Upload Required',
      detail: 'Expected multipart/form-data with apk file field',
    });
  }
  const rawBuffer = await readBoundedUploadBuffer(req);
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2];
  if (!boundary) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Invalid Multipart Boundary',
      detail: 'Missing multipart boundary in Content-Type header',
    });
  }
  const { fields, apkBuffer } = extractMultipartParts(rawBuffer, boundary);
  if (!apkBuffer) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Missing APK File',
      detail: 'Multipart field "apk" is required',
    });
  }
  return { fields, apkBuffer };
}

@Controller('v1')
export class AppReleasesController {
  constructor(private readonly service: AppReleasesService) {}

  @Get('app/latest')
  @UseGuards(DeviceHmacGuard)
  @ApiTags('app')
  @ApiSecurity('device-hmac')
  @ApiOperation({ summary: 'Check latest published Android APK release metadata' })
  async latest(@CurrentDevice() device: DeviceAuthContext, @Req() req: AuthenticatedRequest) {
    const proto = req.header('x-forwarded-proto') ?? req.protocol;
    const host = req.header('x-forwarded-host') ?? req.header('host');
    const originHint = host ? `${proto}://${host}` : '';
    return this.service.getLatestForDevice(device.deviceId, originHint);
  }

  @Get('app/download/:id')
  @ApiTags('app')
  @ApiOperation({ summary: 'Download APK binary using a short-lived signed token' })
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('token') token: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.service.resolveDownload(id, token ?? '');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Apk-Sha256', file.sha256);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.bytes);
  }

  @Get('admin/app-releases')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin', 'support')
  @ApiTags('admin/app-releases')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'List published Android APK releases' })
  async listAdmin() {
    return this.service.listReleases();
  }

  @Post('admin/app-releases')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/app-releases')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Upload and publish a new signed Android APK release' })
  async publish(
    @CurrentAdmin() admin: AdminAuthContext,
    @Req() req: AuthenticatedRequest,
    @ClientIp() ip: string,
  ) {
    const { fields, apkBuffer } = await readMultipartApkUpload(req);
    const parsed = publishAppReleaseSchema.safeParse({
      version_code: fields.version_code,
      version_name: fields.version_name,
      min_supported_version_code: fields.min_supported_version_code ?? '1',
      force: fields.force === 'true' || fields.force === '1',
      notes: fields.notes ?? '',
    });

    if (!parsed.success) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Release Metadata',
        detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
    }

    return this.service.publishRelease({
      input: parsed.data,
      apkBuffer,
      userId: admin.userId,
      ip,
    });
  }

  @Patch('admin/app-releases/:id')
  @UseGuards(AdminJwtGuard, RolesGuard)
  @Roles('owner', 'admin')
  @ApiTags('admin/app-releases')
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Update release flags (active/force/min_supported_version_code/notes)' })
  async update(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateAppReleaseSchema)) body: UpdateAppReleaseInput,
    @ClientIp() ip: string,
  ) {
    return this.service.updateRelease(id, body, admin.userId, ip);
  }
}
