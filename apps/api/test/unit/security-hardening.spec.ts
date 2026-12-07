import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type ArgumentsHost, HttpStatus, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { DrizzleService } from '../../src/common/db/drizzle.service';
import { ProblemDetailsFilter } from '../../src/common/filters/problem-details.filter';
import type { RedisService } from '../../src/common/redis/redis.service';
import type { AuditService } from '../../src/modules/audit/audit.service';
import { AppReleasesService } from '../../src/modules/app-releases/app-releases.service';

describe('Security hardening unit suite (B6, D10)', () => {
  it('rejects non-ZIP APK upload magic bytes and enforces single-use APK download tokens (B6)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resid-apk-sec-'));
    try {
      const apkFile = 'resid-v2-test.apk';
      await fs.writeFile(path.join(tmpDir, apkFile), Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]));

      const releaseRow = {
        id: 'rel-1',
        versionName: '1.0.2',
        versionCode: 2,
        sha256: crypto.createHash('sha256').update(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00])).digest('hex'),
        sizeBytes: 5,
        storageFilename: apkFile,
        releaseNotes: 'test',
        minSupportedVersionCode: 1,
        active: true,
        publishedAt: new Date(),
      };

      const drizzle = {
        db: {
          select: vi.fn(() => ({
            from: vi.fn(() => ({
              where: vi.fn(() => ({
                limit: vi.fn(async () => [releaseRow]),
              })),
            })),
          })),
        },
      } as unknown as DrizzleService;

      const config = {
        env: {
          APP_ENCRYPTION_KEY: 'test-encryption-key-for-apk-tokens-32b',
          APP_RELEASES_DIR: tmpDir,
          PUBLIC_BASE_URL: 'https://pay.example.ir',
        },
      } as unknown as AppConfigService;

      const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;
      const seenKeys = new Set<string>();
      const redis = {
        consumeSingleUseKey: vi.fn(async (scope: string, keyId: string) => {
          const full = `${scope}:${keyId}`;
          if (seenKeys.has(full)) return false;
          seenKeys.add(full);
          return true;
        }),
      } as unknown as RedisService;

      const service = new AppReleasesService(drizzle, config, audit, redis);

      await expect(
        service.publishRelease({
          input: {
            version_name: '1.0.3',
            version_code: 3,
            notes: 'bad payload',
            force: false,
            min_supported_version_code: 1,
          },
          apkBuffer: Buffer.from('#!/bin/sh\necho fake\n', 'utf8'),
          userId: 'user-1',
          ip: '127.0.0.1',
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
      });

      const token = service.mintDownloadToken('rel-1', 'dev-1');
      const firstDownload = await service.resolveDownload('rel-1', token);
      expect(firstDownload.bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);

      await expect(service.resolveDownload('rel-1', token)).rejects.toMatchObject({
        status: HttpStatus.UNAUTHORIZED,
      });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('formats 404 and unhandled exceptions strictly as application/problem+json without HTML (D10)', () => {
    const filter = new ProblemDetailsFilter();

    function runFilter(exception: unknown) {
      let sentStatus = 0;
      let sentContentType = '';
      let sentBody: unknown;
      const res = {
        status(code: number) {
          sentStatus = code;
          return this;
        },
        type(ct: string) {
          sentContentType = ct;
          return this;
        },
        json(payload: unknown) {
          sentBody = payload;
          return this;
        },
      };
      const host = {
        switchToHttp: () => ({
          getRequest: () => ({ method: 'GET', url: '/v1/nonexistent-route', path: '/v1/nonexistent-route' }),
          getResponse: () => res,
        }),
      } as unknown as ArgumentsHost;

      filter.catch(exception, host);
      return { sentStatus, sentContentType, sentBody };
    }

    const notFound = runFilter(new NotFoundException('Cannot GET /v1/nonexistent-route'));
    expect(notFound.sentStatus).toBe(HttpStatus.NOT_FOUND);
    expect(notFound.sentContentType).toBe('application/problem+json');
    expect(notFound.sentBody).toMatchObject({
      status: 404,
      instance: '/v1/nonexistent-route',
    });
    expect((notFound.sentBody as { title?: unknown }).title).toEqual(expect.any(String));

    const unexpected = runFilter(new Error('sensitive internal db error detail'));
    expect(unexpected.sentStatus).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(unexpected.sentContentType).toBe('application/problem+json');
    expect(unexpected.sentBody).toMatchObject({
      status: 500,
      title: 'Internal Server Error',
    });
  });
});
