import {
  HMAC_MAX_SKEW_SECONDS,
} from '@resid/shared';
import { hmacSha256Hex, timingSafeEqualHex } from '@resid/shared/server';

export function parseAndValidateTimestamp(
  rawTimestamp: string | undefined,
  nowMs: number = Date.now(),
  maxSkewSeconds: number = HMAC_MAX_SKEW_SECONDS,
): { ok: true; timestampStr: string; timestampSeconds: number } | { ok: false; reason: string } {
  if (!rawTimestamp || !/^\d+$/.test(rawTimestamp.trim())) {
    return { ok: false, reason: 'Missing or invalid X-Timestamp header' };
  }
  const timestampStr = rawTimestamp.trim();
  const timestampSeconds = Number(timestampStr);
  if (!Number.isFinite(timestampSeconds)) {
    return { ok: false, reason: 'Non-finite X-Timestamp header' };
  }
  const nowSeconds = Math.floor(nowMs / 1000);
  if (Math.abs(nowSeconds - timestampSeconds) > maxSkewSeconds) {
    return { ok: false, reason: 'Timestamp outside allowed +/-300s skew window' };
  }
  return { ok: true, timestampStr, timestampSeconds };
}

/**
 * Device HMAC-SHA256(timestamp + nonce + body, device_secret)
 */
export function verifyDeviceHmacSignature(params: {
  timestamp: string;
  nonce: string;
  rawBody: string;
  signature: string;
  deviceSecret: string;
}): boolean {
  const payload = `${params.timestamp}${params.nonce}${params.rawBody}`;
  const expected = hmacSha256Hex(payload, params.deviceSecret);
  return timingSafeEqualHex(expected, params.signature);
}

/**
 * Merchant HMAC-SHA256(body + timestamp, key_secret)
 */
export function verifyMerchantHmacSignature(params: {
  rawBody: string;
  timestamp: string;
  signature: string;
  keySecret: string;
}): boolean {
  const payload = `${params.rawBody}${params.timestamp}`;
  const expected = hmacSha256Hex(payload, params.keySecret);
  return timingSafeEqualHex(expected, params.signature);
}
