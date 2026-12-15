import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { appReleases } from '@resid/db';
import { ERROR_CODES, type PublishAppReleaseInput } from '@resid/shared';
import { hmacSha256Hex, timingSafeEqualHex } from '@resid/shared/server';
import { and, desc, eq } from 'drizzle-orm';
import { AppConfigService } from '../../common/config/app-config.service';
import { syncUrlWithProxyPort } from '../../common/config/origin-ports';
import { DrizzleService } from '../../common/db/drizzle.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import { AuditService } from '../audit/audit.service';

const DOWNLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;
const APK_ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const SAFE_ORIGIN_REGEX = /^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

interface ParsedDownloadToken {
  releaseId: string;
  deviceId: string;
  expMs: number;
  jti: string;
}

@Injectable()
export class AppReleasesService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private serializeRelease(row: typeof appReleases.$inferSelect) {
    return {
      id: row.id,
      version_code: row.versionCode,
      version_name: row.versionName,
      min_supported_version_code: row.minSupportedVersionCode,
      force: row.force,
      notes: row.notes,
      sha256: row.sha256,
      file_size_bytes: Number(row.fileSizeBytes),
      active: row.active,
      published_at: row.publishedAt.toISOString(),
    };
  }

  async listReleases() {
    const rows = await this.drizzle.db
      .select()
      .from(appReleases)
      .orderBy(desc(appReleases.versionCode));
    return { items: rows.map((r) => this.serializeRelease(r)) };
  }

  private assertPublishInputs(input: PublishAppReleaseInput, apkBuffer: Buffer): void {
    if (apkBuffer.length < 4 || !apkBuffer.subarray(0, 4).equals(APK_ZIP_MAGIC)) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid APK Binary',
        detail: 'Uploaded file is not a valid APK/ZIP archive (missing PK magic header)',
      });
    }
    if (input.min_supported_version_code > input.version_code) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid min_supported_version_code',
        detail: 'min_supported_version_code cannot exceed version_code',
      });
    }
  }

  private resolveSafeReleasePath(storageFilename: string): string {
    const releasesDir = path.resolve(this.config.env.APP_RELEASES_DIR);
    const safeName = path.basename(storageFilename);
    const resolved = path.resolve(releasesDir, safeName);
    if (!resolved.startsWith(`${releasesDir}${path.sep}`)) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Storage Path',
        detail: 'Resolved release binary path escapes configured storage directory',
      });
    }
    return resolved;
  }

  async publishRelease(params: {
    input: PublishAppReleaseInput;
    apkBuffer: Buffer;
    userId: string;
    ip: string;
  }) {
    const { input, apkBuffer, userId, ip } = params;
    this.assertPublishInputs(input, apkBuffer);

    const existing = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(eq(appReleases.versionCode, input.version_code))
      .limit(1);
    if (existing.length > 0) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Duplicate Version Code',
        detail: `Release version_code ${input.version_code} already exists`,
      });
    }

    const releasesDir = path.resolve(this.config.env.APP_RELEASES_DIR);
    await fs.mkdir(releasesDir, { recursive: true });
    const sha256 = crypto.createHash('sha256').update(apkBuffer).digest('hex');
    const storageFilename = `resid-v${input.version_code}-${crypto.randomUUID()}.apk`;
    await fs.writeFile(this.resolveSafeReleasePath(storageFilename), apkBuffer);

    const inserted = await this.drizzle.db
      .insert(appReleases)
      .values({
        versionCode: input.version_code,
        versionName: input.version_name,
        minSupportedVersionCode: input.min_supported_version_code,
        force: input.force,
        notes: input.notes,
        sha256,
        fileSizeBytes: BigInt(apkBuffer.length),
        storageFilename,
        active: true,
        publishedBy: userId,
        publishedAt: new Date(),
      })
      .returning();

    const row = inserted[0];
    if (!row) throw new Error('Failed to record published APK release');
    const serialized = this.serializeRelease(row);
    await this.audit.log({
      actorUserId: userId,
      merchantId: null,
      action: 'app_release.publish',
      entity: 'app_release',
      entityId: row.id,
      before: null,
      after: serialized,
      ip,
    });
    return serialized;
  }

  async updateRelease(
    id: string,
    patch: { active?: boolean; force?: boolean; min_supported_version_code?: number; notes?: string },
    userId: string,
    ip: string,
  ) {
    const existing = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(eq(appReleases.id, id))
      .limit(1);
    const before = existing[0];
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Release Not Found',
        detail: 'Target app release does not exist',
      });
    }

    const minSupported = patch.min_supported_version_code ?? before.minSupportedVersionCode;
    if (minSupported > before.versionCode) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid Minimum Version',
        detail: 'min_supported_version_code cannot exceed release version_code',
      });
    }

    const updated = await this.drizzle.db
      .update(appReleases)
      .set({
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.force !== undefined ? { force: patch.force } : {}),
        ...(patch.min_supported_version_code !== undefined
          ? { minSupportedVersionCode: patch.min_supported_version_code }
          : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(appReleases.id, id))
      .returning();

    const after = updated[0] ?? before;
    await this.audit.log({
      actorUserId: userId,
      merchantId: null,
      action: 'app_release.update',
      entity: 'app_release',
      entityId: id,
      before: this.serializeRelease(before),
      after: this.serializeRelease(after),
      ip,
    });
    return this.serializeRelease(after);
  }

  async getLatestForDevice(deviceId: string, baseOriginHint: string) {
    const rows = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(eq(appReleases.active, true))
      .orderBy(desc(appReleases.versionCode))
      .limit(1);

    const latest = rows[0];
    if (!latest) {
      return {
        version_code: 0,
        version_name: '0.0.0',
        apk_url: null,
        sha256: null,
        notes: '',
        min_supported_version_code: 1,
        force: false,
      };
    }

    const token = this.mintDownloadToken(latest.id, deviceId);
    const relativePath = `/v1/app/download/${latest.id}?token=${encodeURIComponent(token)}`;
    const rawPublicBase = this.config.env.PUBLIC_BASE_URL?.trim() || '';
    const configuredOrigin = rawPublicBase
      ? syncUrlWithProxyPort(
          rawPublicBase,
          this.config.env.CADDY_HTTP_PORT,
          this.config.env.CADDY_HTTPS_PORT,
        )
      : '';
    const safeHint = SAFE_ORIGIN_REGEX.test(baseOriginHint) ? baseOriginHint : '';
    const origin = configuredOrigin || safeHint;
    const apkUrl = origin ? `${origin.replace(/\/+$/, '')}${relativePath}` : relativePath;

    return {
      version_code: latest.versionCode,
      version_name: latest.versionName,
      apk_url: apkUrl,
      sha256: latest.sha256,
      notes: latest.notes,
      min_supported_version_code: latest.minSupportedVersionCode,
      force: latest.force,
    };
  }

  private async consumeSingleUseDownloadToken(releaseId: string, token: string): Promise<void> {
    const parsedToken = this.parseAndVerifyDownloadToken(releaseId, token);
    if (!parsedToken) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Invalid Download Token',
        detail: 'APK download token is missing, invalid, or expired',
      });
    }
    if (!this.redis) return;
    const ttlSec = Math.max(30, Math.ceil((parsedToken.expMs - Date.now()) / 1000));
    const fresh = await this.redis.consumeSingleUseKey('apkdl', parsedToken.jti, ttlSec);
    if (!fresh) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Download Token Already Used',
        detail: 'Single-use APK download token has already been redeemed',
      });
    }
  }

  private async loadAndVerifyApkBytes(
    storageFilename: string,
    expectedSha256: string,
  ): Promise<Buffer> {
    const fullPath = this.resolveSafeReleasePath(storageFilename);
    const bytes = await fs.readFile(fullPath).catch(() => null);
    if (!bytes) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'APK File Missing',
        detail: 'APK binary could not be read from release storage',
      });
    }
    const actualHash = crypto.createHash('sha256').update(bytes).digest('hex');
    if (!timingSafeEqualHex(actualHash, expectedSha256)) {
      throw new AppProblemException({
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ERROR_CODES.CONFLICT,
        title: 'APK Integrity Mismatch',
        detail: 'Stored APK checksum does not match database record',
      });
    }
    return bytes;
  }

  async resolveDownload(releaseId: string, token: string): Promise<{
    bytes: Buffer;
    filename: string;
    sha256: string;
  }> {
    await this.consumeSingleUseDownloadToken(releaseId, token);

    const rows = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(eq(appReleases.id, releaseId))
      .limit(1);
    const release = rows[0];
    if (!release || !release.active) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Release Not Found',
        detail: 'Requested APK release is unavailable',
      });
    }

    const bytes = await this.loadAndVerifyApkBytes(release.storageFilename, release.sha256);
    return {
      bytes,
      filename: `resid-v${release.versionName}-${release.versionCode}.apk`,
      sha256: release.sha256,
    };
  }

  mintDownloadToken(releaseId: string, deviceId: string, nowMs = Date.now()): string {
    const exp = nowMs + DOWNLOAD_TOKEN_TTL_MS;
    const jti = crypto.randomBytes(12).toString('hex');
    const payload = `${releaseId}.${deviceId}.${exp}.${jti}`;
    const sig = hmacSha256Hex(payload, this.config.env.APP_ENCRYPTION_KEY);
    return Buffer.from(`${payload}.${sig}`, 'utf8').toString('base64url');
  }

  private parseAndVerifyDownloadToken(
    releaseId: string,
    token: string,
    nowMs = Date.now(),
  ): ParsedDownloadToken | null {
    if (!token) return null;
    try {
      const parts = Buffer.from(token, 'base64url').toString('utf8').split('.');
      if (parts.length !== 5 || parts.some((p) => !p)) return null;
      const [tokReleaseId, tokDeviceId, expStr, jti, sig] = parts as [
        string,
        string,
        string,
        string,
        string,
      ];
      const expMs = Number(expStr);
      if (tokReleaseId !== releaseId || !Number.isFinite(expMs) || expMs <= nowMs) {
        return null;
      }
      const expected = hmacSha256Hex(
        `${tokReleaseId}.${tokDeviceId}.${expStr}.${jti}`,
        this.config.env.APP_ENCRYPTION_KEY,
      );
      return timingSafeEqualHex(sig, expected)
        ? { releaseId: tokReleaseId, deviceId: tokDeviceId, expMs, jti }
        : null;
    } catch {
      return null;
    }
  }

  verifyDownloadToken(releaseId: string, token: string, nowMs = Date.now()): boolean {
    return this.parseAndVerifyDownloadToken(releaseId, token, nowMs) !== null;
  }

  async getLatestPublicMetadata() {
    const rows = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(eq(appReleases.active, true))
      .orderBy(desc(appReleases.versionCode))
      .limit(1);
    const latest = rows[0];
    if (!latest) return null;
    return {
      version_code: latest.versionCode,
      version_name: latest.versionName,
      min_supported_version_code: latest.minSupportedVersionCode,
      sha256: latest.sha256,
      file_size_bytes: Number(latest.fileSizeBytes),
      notes: latest.notes,
      published_at: latest.publishedAt.toISOString(),
      download_url: '/dl/latest.apk',
      versioned_url: `/dl/${encodeURIComponent(latest.versionName)}/resid.apk`,
    };
  }

  async resolvePublicApkByVersion(rawVersion: string): Promise<{
    bytes: Buffer;
    filename: string;
    sha256: string;
  }> {
    const clean = rawVersion.trim();
    if (
      !clean ||
      clean.includes('..') ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(clean)
    ) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Release Not Found',
        detail: 'Requested APK version is invalid',
      });
    }

    const rows = await this.drizzle.db
      .select()
      .from(appReleases)
      .where(and(eq(appReleases.versionName, clean), eq(appReleases.active, true)))
      .orderBy(desc(appReleases.versionCode))
      .limit(1);

    const release = rows[0];
    if (!release) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Release Not Found',
        detail: 'Requested APK version does not exist',
      });
    }

    const bytes = await this.loadAndVerifyApkBytes(release.storageFilename, release.sha256);
    return {
      bytes,
      filename: `resid-${clean}.apk`,
      sha256: release.sha256,
    };
  }
}
