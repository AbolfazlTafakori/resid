import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * SSRF egress guard for outbound requests to merchant-controlled URLs (webhooks).
 *
 * Merchants can register arbitrary webhook URLs, so before the server fetches one it must be
 * proven to point at a public host. We reject non-http(s) schemes and any hostname that resolves
 * to a loopback, link-local, private, CGNAT, multicast or otherwise non-routable address — which
 * blocks cloud metadata endpoints (169.254.169.254), localhost and internal services.
 *
 * Note: a DNS-rebinding attacker can still race the resolution done here against the one fetch()
 * performs. That residual TOCTOU gap is accepted; closing it fully requires pinning the resolved
 * IP into the socket connection, which the platform fetch does not expose.
 */

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  return [
    a === 0, // "this" network
    a === 10, // private
    a === 127, // loopback
    a === 169 && b === 254, // link-local + cloud metadata
    a === 172 && b >= 16 && b <= 31, // private
    a === 192 && b === 168, // private
    a === 100 && b >= 64 && b <= 127, // CGNAT (RFC 6598)
    a >= 224, // multicast / reserved / broadcast
  ].some(Boolean);
}

function isBlockedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true; // loopback / unspecified
  if (lower.startsWith('fe80') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // link-local
  }
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique-local
  if (lower.startsWith('ff')) return true; // multicast
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
  }
  return false;
}

export function isBlockedAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return isBlockedIpv4(ip);
  if (net.isIPv6(ip)) return isBlockedIpv6(ip);
  return true; // unknown format → block
}

export async function assertPublicHttpUrl(rawUrl: string, allowPrivate = false): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid webhook URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Blocked webhook scheme: ${url.protocol}`);
  }

  if (allowPrivate) return;

  const host = url.hostname.replace(/^\[/, '').replace(/\]$/, '');

  let addresses: Array<{ address: string }>;
  if (net.isIP(host)) {
    addresses = [{ address: host }];
  } else {
    addresses = await dns.lookup(host, { all: true });
  }

  if (addresses.length === 0) {
    throw new Error('Webhook host did not resolve');
  }
  for (const entry of addresses) {
    if (isBlockedAddress(entry.address)) {
      throw new Error(
        'Webhook host resolves to a blocked (private/loopback/link-local) address',
      );
    }
  }
}
