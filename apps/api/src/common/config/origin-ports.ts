/**
 * Helpers that keep public URLs and CORS origin allowlists aligned when the
 * Caddy reverse proxy is mapped to non-default host ports (e.g. 8080 / 8443).
 */

function isDefaultPortForProtocol(protocol: string, port: number): boolean {
  if (protocol === 'http:') return port === 80;
  if (protocol === 'https:') return port === 443;
  return true;
}

function targetPortForProtocol(protocol: string, httpPort: number, httpsPort: number): number | null {
  if (protocol === 'http:') return httpPort;
  if (protocol === 'https:') return httpsPort;
  return null;
}

/**
 * Rewrites a URL without an explicit `:port` to include the active Caddy host
 * port when non-standard (`httpPort !== 80` or `httpsPort !== 443`).
 * Explicit ports already present in `rawUrl` are preserved as-is.
 */
export function syncUrlWithProxyPort(
  rawUrl: string,
  httpPort: number,
  httpsPort: number,
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const targetPort = targetPortForProtocol(parsed.protocol, httpPort, httpsPort);
  if (targetPort === null || parsed.port !== '' || isDefaultPortForProtocol(parsed.protocol, targetPort)) {
    return trimmed.replace(/\/+$/, '');
  }

  parsed.port = String(targetPort);
  const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${path}${parsed.search}`;
}

/**
 * Parses `CORS_ORIGIN` CSV and preserves every configured origin while also
 * adding alternate-port variants when Caddy uses non-default ports.
 */
export function syncCorsOriginsWithProxyPorts(
  corsOriginCsv: string,
  httpPort: number,
  httpsPort: number,
): string[] {
  const result = new Set<string>();
  const rawEntries = corsOriginCsv
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry !== '*');

  for (const entry of rawEntries) {
    result.add(entry);
    const synced = syncUrlWithProxyPort(entry, httpPort, httpsPort);
    if (synced) {
      result.add(synced);
    }
  }

  return Array.from(result);
}
