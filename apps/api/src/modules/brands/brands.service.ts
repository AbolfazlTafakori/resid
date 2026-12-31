import fs from 'node:fs/promises';
import path from 'node:path';
import { HttpStatus, Injectable } from '@nestjs/common';
import { merchantBrands, merchants } from '@resid/db';
import { ERROR_CODES, MAX_BRAND_LOGO_BYTES, type UpdateMerchantBrandInput } from '@resid/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { AppConfigService } from '../../common/config/app-config.service';
import { DrizzleService } from '../../common/db/drizzle.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AuditService } from '../audit/audit.service';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOGO_FILE_REGEX = /^logo\.(png|svg|webp)$/i;

type LogoFormat = { ext: 'png' | 'svg' | 'webp'; mime: string };

function isUnsafeSvgText(text: string): boolean {
  return (
    /<script/i.test(text) ||
    /\bon[a-z]+\s*=/i.test(text) ||
    /javascript:/i.test(text) ||
    /<foreignObject/i.test(text)
  );
}

function validateSvgLogo(bytes: Buffer): LogoFormat {
  const text = bytes.toString('utf8').trim();
  const looksSvg = (text.startsWith('<svg') || text.startsWith('<?xml')) && /<svg[\s>]/i.test(text);
  if (!looksSvg) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Unsupported Logo Format',
      detail: 'Logo must be a valid PNG, WebP, or safe SVG file',
    });
  }
  if (isUnsafeSvgText(text)) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Unsafe SVG Content',
      detail: 'SVG logos cannot contain scripts, event handlers, or foreignObject elements',
    });
  }
  return { ext: 'svg', mime: 'image/svg+xml' };
}

function isWebpMagic(bytes: Buffer): boolean {
  return (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function detectAndValidateLogo(bytes: Buffer): LogoFormat {
  if (bytes.length === 0 || bytes.length > MAX_BRAND_LOGO_BYTES) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Invalid Logo Size',
      detail: `Logo file must be non-empty and at most ${MAX_BRAND_LOGO_BYTES} bytes (500 KB)`,
    });
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (isWebpMagic(bytes)) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return validateSvgLogo(bytes);
}

function serializeBrand(merchantId: string, row?: typeof merchantBrands.$inferSelect | null) {
  if (!row) {
    return {
      merchant_id: merchantId,
      logo_url: null,
      accent_color: '#0055FF',
      bg_color: null,
      radius: 'lg' as const,
      font_scale: 1,
      logo_position: 'top' as const,
      instructions_text: null,
      success_text: null,
      show_powered_by: true,
      updated_at: null,
    };
  }
  return {
    merchant_id: merchantId,
    logo_url: row.logoUrl,
    accent_color: row.accentColor,
    bg_color: row.bgColor,
    radius: row.radius,
    font_scale: Number(row.fontScale),
    logo_position: row.logoPosition,
    instructions_text: row.instructionsText,
    success_text: row.successText,
    show_powered_by: row.showPoweredBy,
    updated_at: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class BrandsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async getBrand(merchantId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(merchantBrands)
      .where(eq(merchantBrands.merchantId, merchantId))
      .limit(1);
    return serializeBrand(merchantId, rows[0] ?? null);
  }

  async updateBrand(
    merchantId: string,
    actorUserId: string,
    input: UpdateMerchantBrandInput,
    ip: string,
  ) {
    const mRows = await this.drizzle.db
      .select({ id: merchants.id })
      .from(merchants)
      .where(and(eq(merchants.id, merchantId), isNull(merchants.deletedAt)))
      .limit(1);
    if (mRows.length === 0) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    const before = await this.getBrand(merchantId);
    const values = {
      merchantId,
      accentColor: input.accent_color ?? before.accent_color,
      bgColor: input.bg_color !== undefined ? input.bg_color : before.bg_color,
      radius: input.radius ?? before.radius,
      fontScale: (input.font_scale ?? before.font_scale).toFixed(2),
      logoPosition: input.logo_position ?? before.logo_position,
      instructionsText:
        input.instructions_text !== undefined ? input.instructions_text : before.instructions_text,
      successText: input.success_text !== undefined ? input.success_text : before.success_text,
      showPoweredBy:
        input.show_powered_by !== undefined ? input.show_powered_by : before.show_powered_by,
      logoUrl: input.logo_url !== undefined ? input.logo_url : before.logo_url,
      updatedAt: new Date(),
    };

    const upserted = await this.drizzle.db
      .insert(merchantBrands)
      .values(values)
      .onConflictDoUpdate({ target: merchantBrands.merchantId, set: values })
      .returning();

    const after = serializeBrand(merchantId, upserted[0] ?? null);
    await this.audit.log({
      actorUserId,
      merchantId,
      action: 'merchant_brand.update',
      entity: 'merchant_brand',
      entityId: merchantId,
      before,
      after,
      ip,
    });
    return after;
  }

  async saveLogo(merchantId: string, actorUserId: string, rawBytes: Buffer, ip: string) {
    if (!UUID_REGEX.test(merchantId)) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Merchant ID',
        detail: 'Merchant ID must be a valid UUID',
      });
    }
    const fmt = detectAndValidateLogo(rawBytes);
    const rootDir = path.resolve(this.config.env.APP_BRANDS_DIR);
    const merchantDir = path.resolve(rootDir, merchantId);
    if (!merchantDir.startsWith(`${rootDir}${path.sep}`)) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Path',
        detail: 'Brand storage path rejected',
      });
    }

    await fs.mkdir(merchantDir, { recursive: true });
    for (const candidateExt of ['png', 'svg', 'webp'] as const) {
      if (candidateExt !== fmt.ext) {
        await fs.unlink(path.resolve(merchantDir, `logo.${candidateExt}`)).catch(() => undefined);
      }
    }
    await fs.writeFile(path.resolve(merchantDir, `logo.${fmt.ext}`), rawBytes);
    return this.updateBrand(
      merchantId,
      actorUserId,
      { logo_url: `/brand/${merchantId}/logo.${fmt.ext}` },
      ip,
    );
  }

  async loadPublicLogo(
    merchantId: string,
    filename: string,
  ): Promise<{ bytes: Buffer; contentType: string }> {
    if (!UUID_REGEX.test(merchantId) || !LOGO_FILE_REGEX.test(filename)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Logo Not Found',
        detail: 'Requested brand logo was not found',
      });
    }
    const rootDir = path.resolve(this.config.env.APP_BRANDS_DIR);
    const targetPath = path.resolve(rootDir, merchantId, path.basename(filename));
    if (!targetPath.startsWith(`${rootDir}${path.sep}`)) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Logo Not Found',
        detail: 'Requested brand logo was not found',
      });
    }
    const bytes = await fs.readFile(targetPath).catch(() => null);
    if (!bytes) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Logo Not Found',
        detail: 'Brand logo asset has not been uploaded',
      });
    }
    const lower = filename.toLowerCase();
    const contentType = lower.endsWith('.svg')
      ? 'image/svg+xml'
      : lower.endsWith('.webp')
        ? 'image/webp'
        : 'image/png';
    return { bytes, contentType };
  }
}
