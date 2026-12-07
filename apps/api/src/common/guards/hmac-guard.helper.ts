import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import type { Response } from 'express';
import { AppProblemException } from '../errors/problem.exception';
import type { RedisService } from '../redis/redis.service';
import type { AuthenticatedRequest } from '../types/auth.types';

export interface DeviceHmacHeaders {
  deviceIdentifier: string;
  nonce: string;
  signature: string;
  rawTimestamp: string | undefined;
}

export interface MerchantHmacHeaders {
  apiId: string;
  signature: string;
  nonce: string | undefined;
  rawTimestamp: string | undefined;
}

export async function enforceRateLimitBucket(params: {
  redis: RedisService;
  res: Response;
  bucketKey: string;
  limitPerMin: number;
  title?: string;
  detailPrefix?: string;
}): Promise<void> {
  const rl = await params.redis.consumeTokenBucket(params.bucketKey, params.limitPerMin);
  params.res.setHeader('X-RateLimit-Limit', String(params.limitPerMin));
  params.res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
  if (!rl.allowed) {
    params.res.setHeader('Retry-After', String(rl.retryAfterSeconds));
    throw new AppProblemException({
      status: HttpStatus.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMITED,
      title: params.title ?? 'Rate Limit Exceeded',
      detail: `${params.detailPrefix ?? 'Rate limit exceeded'} (${params.limitPerMin} req/min)`,
    });
  }
}

export function readMerchantHmacHeaders(req: AuthenticatedRequest): MerchantHmacHeaders | null {
  const apiId = req.header('x-api-id')?.trim();
  const signature = req.header('x-signature')?.trim();
  if (!apiId || !signature) return null;
  const rawNonce = req.header('x-nonce')?.trim();
  return {
    apiId,
    signature,
    nonce: rawNonce && rawNonce.length <= 128 ? rawNonce : undefined,
    rawTimestamp: req.header('x-timestamp'),
  };
}

export function readDeviceHmacHeaders(req: AuthenticatedRequest): DeviceHmacHeaders | null {
  const deviceIdentifier = (req.header('x-device-id') ?? req.header('x-device-uuid'))?.trim();
  const nonce = req.header('x-nonce')?.trim();
  const signature = req.header('x-signature')?.trim();
  if (!deviceIdentifier || !nonce || nonce.length > 128 || !signature) {
    return null;
  }
  return {
    deviceIdentifier,
    nonce,
    signature,
    rawTimestamp: req.header('x-timestamp'),
  };
}
