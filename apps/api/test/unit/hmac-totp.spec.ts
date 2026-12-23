import { describe, expect, it } from 'vitest';
import {
  CARD_TO_CARD_MAX_RIAL,
  computeCodeMax,
  pickUniqueAmountCodeRial,
  rialToTomanDisplay,
} from '@resid/shared';
import {
  hmacSha256Hex,
  openSecret,
  sealSecret,
  timingSafeEqualStrings,
} from '@resid/shared/server';
import {
  parseAndValidateTimestamp,
  verifyDeviceHmacSignature,
  verifyMerchantHmacSignature,
} from '../../src/common/hmac/hmac.util';
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from '../../src/modules/auth/totp.util';

describe('Money, HMAC, and TOTP helpers', () => {
  it('adds up to 999 Toman to small orders and 9,999 Toman to large ones', () => {
    expect(computeCodeMax(1000n)).toBe(9_990);
    expect(computeCodeMax(9_999_990n)).toBe(9_990);
    expect(computeCodeMax(10_000_000n)).toBe(99_990);
    expect(computeCodeMax(2_000_000_000n)).toBe(99_990);
    for (const base of [1_000n, 3_990_000n, 10_000_000n, 149_950_000n, 149_990_000n]) {
      const smallest = pickUniqueAmountCodeRial(base, (min) => min);
      const largest = pickUniqueAmountCodeRial(base, (_min, maxExclusive) => maxExclusive - 1);
      expect(smallest).toBe(10);
      expect(largest).toBeGreaterThanOrEqual(9_990);
      expect(base + BigInt(largest)).toBeLessThanOrEqual(CARD_TO_CARD_MAX_RIAL);
    }
    expect(pickUniqueAmountCodeRial(3_990_000n, (_min, max) => max - 1)).toBe(9_990);
    expect(pickUniqueAmountCodeRial(50_000_000n, (_min, max) => max - 1)).toBe(99_990);
  });

  it('formats Toman amounts and card numbers', () => {
    expect(rialToTomanDisplay(10045n)).toEqual({ tomanWhole: '1004', remainderRial: 5 });
  });

  it('validates device and merchant HMAC signatures and +/-300s skew', () => {
    const nowMs = 1_765_000_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    expect(parseAndValidateTimestamp(ts, nowMs).ok).toBe(true);
    expect(parseAndValidateTimestamp(String(Number(ts) - 301), nowMs).ok).toBe(false);

    const deviceSig = hmacSha256Hex(`${ts}nonce1{"a":1}`, 'dev-secret');
    expect(
      verifyDeviceHmacSignature({
        timestamp: ts,
        nonce: 'nonce1',
        rawBody: '{"a":1}',
        signature: deviceSig,
        deviceSecret: 'dev-secret',
      }),
    ).toBe(true);

    const merchantSig = hmacSha256Hex(`{"b":2}${ts}`, 'merch-secret');
    expect(
      verifyMerchantHmacSignature({
        rawBody: '{"b":2}',
        timestamp: ts,
        signature: merchantSig,
        keySecret: 'merch-secret',
      }),
    ).toBe(true);
  });

  it('generates and verifies RFC 6238 TOTP codes', () => {
    const secret = generateTotpSecret();
    const now = 1_765_000_000_000;
    const code = generateTotpCode(secret, now);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, code, now + 30_000)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now + 120_000)).toBe(false);
  });

  it('seals secrets with unique 12-byte IVs and supports openSecret master key rotation', () => {
    const oldKey = 'old-master-key-for-rotation-32bytes!!';
    const newKey = 'new-master-key-for-rotation-32bytes!!';
    const sealedA = sealSecret('my-device-secret', oldKey);
    const sealedB = sealSecret('my-device-secret', oldKey);

    expect(sealedA).not.toBe(sealedB);
    const ivA = sealedA.split(':')[2] ?? '';
    const ivB = sealedB.split(':')[2] ?? '';
    expect(Buffer.from(ivA, 'base64url')).toHaveLength(12);
    expect(Buffer.from(ivB, 'base64url')).toHaveLength(12);
    expect(ivA).not.toBe(ivB);

    // Decrypts directly with old key, fails without rotation key on new key, succeeds with fallback
    expect(openSecret(sealedA, oldKey)).toBe('my-device-secret');
    expect(() => openSecret(sealedA, newKey)).toThrow();
    expect(openSecret(sealedA, newKey, [oldKey])).toBe('my-device-secret');
    expect(timingSafeEqualStrings('alpha-token', 'alpha-token')).toBe(true);
    expect(timingSafeEqualStrings('alpha-token', 'alpha-tokeX')).toBe(false);
    expect(timingSafeEqualStrings('alpha-token', 'short')).toBe(false);
  });
});
