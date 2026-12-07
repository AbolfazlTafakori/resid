import { All, Controller, Get, HttpStatus, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ERROR_CODES } from '@resid/shared';
import type { Response } from 'express';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AppReleasesService } from './app-releases.service';

@ApiTags('public')
@Controller('dl')
export class PublicApkController {
  constructor(private readonly service: AppReleasesService) {}

  @Get('latest.json')
  @ApiOperation({ summary: 'Get latest active APK metadata for public /download page' })
  async latestJson() {
    const meta = await this.service.getLatestPublicMetadata();
    if (!meta) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'No Published Release',
        detail: 'No active Android APK release has been published yet',
      });
    }
    return meta;
  }

  @Get('latest.apk')
  @ApiOperation({ summary: 'Redirect to latest active versioned Android APK' })
  async latestRedirect(@Res() res: Response) {
    const meta = await this.service.getLatestPublicMetadata();
    if (!meta) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'No Published Release',
        detail: 'No active Android APK release has been published yet',
      });
    }
    res.redirect(HttpStatus.FOUND, meta.versioned_url);
  }

  @Get(':version/resid.apk')
  @ApiOperation({ summary: 'Download a specific published Android APK safely' })
  async downloadVersioned(@Param('version') version: string, @Res() res: Response) {
    const file = await this.service.resolvePublicApkByVersion(version);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Apk-Sha256', file.sha256);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(file.bytes);
  }

  @All('*path')
  @ApiOperation({ summary: 'Reject unknown or path-traversal /dl requests with 404' })
  rejectUnknownPath(): never {
    throw new AppProblemException({
      status: HttpStatus.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
      title: 'APK Path Not Found',
      detail: 'Requested download resource was not found',
    });
  }
}
