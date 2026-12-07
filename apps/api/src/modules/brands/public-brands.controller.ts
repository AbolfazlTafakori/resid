import { All, Controller, Get, HttpStatus, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ERROR_CODES } from '@resid/shared';
import type { Response } from 'express';
import { AppProblemException } from '../../common/errors/problem.exception';
import { BrandsService } from './brands.service';

@ApiTags('public')
@Controller('brand')
export class PublicBrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Get(':merchantId/:filename')
  @ApiOperation({ summary: 'Serve immutable merchant checkout logo asset (PNG/SVG/WebP)' })
  async getLogo(
    @Param('merchantId') merchantId: string,
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const asset = await this.brandsService.loadPublicLogo(merchantId, filename);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (asset.contentType === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', 'sandbox');
    }
    res.send(asset.bytes);
  }

  @All('*path')
  rejectUnknownBrandPath(): never {
    throw new AppProblemException({
      status: HttpStatus.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
      title: 'Brand Asset Not Found',
      detail: 'Requested brand asset does not exist',
    });
  }
}
