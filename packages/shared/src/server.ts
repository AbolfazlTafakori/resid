import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SEAL_PREFIX = 'enc:v1:';
const SCRYPT_PREFIX = 'scrypt:v1:';

function deriveAesKey(masterKey: string): Buffer {
  return crypto.createHash('sha256').update(masterKey, 'utf8').digest();
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function generateBase62Token(length = 24): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += BASE62_ALPHABET[crypto.randomInt(0, BASE62_ALPHABET.length)] ?? '0';
  }
  return out;
}

export function hmacSha256Hex(message: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(message, 'utf8').digest('hex');
}

export function buildReturnSignaturePayload(params: {
  orderRef: string;
  status: string;
  totalRial: number | string | bigint;
}): string {
  return `order_ref=${params.orderRef}&status=${params.status}&total_rial=${String(params.totalRial)}`;
}

/**
 * Appends signed query parameters (?order_ref=&status=&total_rial=&sig=) onto callback_url
 * using HMAC-SHA256 with the merchant's webhook secret.
 */
export function buildSignedReturnUrl(
  callbackUrl: string,
  params: { orderRef: string; status: string; totalRial: number | string | bigint },
  webhookSecret: string,
): string {
  const url = new URL(callbackUrl);
  const totalStr = String(params.totalRial);
  const sig = hmacSha256Hex(
    buildReturnSignaturePayload({ orderRef: params.orderRef, status: params.status, totalRial: totalStr }),
    webhookSecret,
  );
  url.searchParams.set('order_ref', params.orderRef);
  url.searchParams.set('status', params.status);
  url.searchParams.set('total_rial', totalStr);
  url.searchParams.set('sig', sig);
  return url.toString();
}

export function verifyReturnSignature(
  params: { orderRef: string; status: string; totalRial: number | string | bigint; sig: string },
  webhookSecret: string,
): boolean {
  const expected = hmacSha256Hex(
    buildReturnSignaturePayload({
      orderRef: params.orderRef,
      status: params.status,
      totalRial: params.totalRial,
    }),
    webhookSecret,
  );
  return timingSafeEqualHex(params.sig, expected);
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  return timingSafeEqualStrings(normA, normB);
}

export function timingSafeEqualStrings(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function decryptWithKey(ivB64: string, tagB64: string, ctB64: string, masterKey: string): string {
  const key = deriveAesKey(masterKey);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ctB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Authenticated AES-256-GCM encryption for HMAC shared secrets stored at rest
 * in key_secret_hash / hmac_secret_hash / webhook_secret.
 */
export function sealSecret(plaintext: string, masterKey: string): string {
  const key = deriveAesKey(masterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SEAL_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function openSecret(
  sealed: string,
  masterKey: string,
  previousMasterKeys: readonly string[] = [],
): string {
  if (!sealed.startsWith(SEAL_PREFIX)) {
    throw new Error('Invalid sealed secret format');
  }
  const parts = sealed.slice(SEAL_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed sealed secret payload');
  }
  const [ivB64, tagB64, ctB64] = parts;
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error('Missing sealed secret segment');
  }

  const candidateKeys = [masterKey, ...previousMasterKeys].filter(Boolean);
  let lastError: unknown;
  for (const candidate of candidateKeys) {
    try {
      return decryptWithKey(ivB64, tagB64, ctB64, candidate);
    } catch (err: unknown) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to decrypt sealed secret');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored.startsWith(SCRYPT_PREFIX)) {
    return false;
  }
  const parts = stored.slice(SCRYPT_PREFIX.length).split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return timingSafeEqualHex(derivedHex, expectedHex);
}

export function computeInboundDedupeHash(params: {
  deviceUuid: string;
  sender: string;
  bankTsIso: string;
  body: string;
}): string {
  const canonicalTs = new Date(params.bankTsIso).toISOString();
  const payload = `${params.deviceUuid}|${params.sender}|${canonicalTs}|${params.body}`;
  return sha256Hex(payload);
}

/**
 * Loads .env files from candidate paths without overwriting already-defined process.env keys.
 */
export function loadWorkspaceEnv(startDir: string = process.cwd()): void {
  const candidates = [
    path.resolve(startDir, '.env'),
    path.resolve(startDir, '../../apps/api/.env'),
    path.resolve(startDir, '../../.env'),
    path.resolve(startDir, 'apps/api/.env'),
  ];
  const seen = new Set<string>();
  for (const filePath of candidates) {
    if (seen.has(filePath) || !fs.existsSync(filePath)) {
      continue;
    }
    seen.add(filePath);
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}
