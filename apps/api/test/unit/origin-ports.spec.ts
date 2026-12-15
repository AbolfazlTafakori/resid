import { describe, expect, it } from 'vitest';
import {
  syncCorsOriginsWithProxyPorts,
  syncUrlWithProxyPort,
} from '../../src/common/config/origin-ports';

describe('origin-ports helpers', () => {
  describe('syncUrlWithProxyPort', () => {
    it('leaves URLs untouched when Caddy uses standard ports 80 and 443', () => {
      expect(syncUrlWithProxyPort('http://pay.localhost', 80, 443)).toBe('http://pay.localhost');
      expect(syncUrlWithProxyPort('https://pay.example.com/', 80, 443)).toBe('https://pay.example.com');
      expect(syncUrlWithProxyPort('http://localhost/api', 80, 443)).toBe('http://localhost/api');
    });

    it('appends alternate http/https ports when URL omits an explicit port', () => {
      expect(syncUrlWithProxyPort('http://pay.localhost', 8080, 8443)).toBe(
        'http://pay.localhost:8080',
      );
      expect(syncUrlWithProxyPort('http://localhost/api', 8080, 8443)).toBe(
        'http://localhost:8080/api',
      );
      expect(syncUrlWithProxyPort('https://pay.example.com', 8080, 8443)).toBe(
        'https://pay.example.com:8443',
      );
    });

    it('preserves explicit ports already present in the configured URL', () => {
      expect(syncUrlWithProxyPort('http://localhost:3002', 8080, 8443)).toBe(
        'http://localhost:3002',
      );
      expect(syncUrlWithProxyPort('https://pay.example.com:9443/api', 8080, 8443)).toBe(
        'https://pay.example.com:9443/api',
      );
    });
  });

  describe('syncCorsOriginsWithProxyPorts', () => {
    it('adds alternate port origins alongside base origins while filtering wildcards', () => {
      expect(
        syncCorsOriginsWithProxyPorts('http://localhost, http://pay.localhost, *', 8080, 8443),
      ).toEqual([
        'http://localhost',
        'http://localhost:8080',
        'http://pay.localhost',
        'http://pay.localhost:8080',
      ]);
    });

    it('supports both http and https entries without duplicates', () => {
      expect(
        syncCorsOriginsWithProxyPorts(
          'https://panel.example.com,https://panel.example.com:8443,http://localhost:3000',
          8080,
          8443,
        ),
      ).toEqual([
        'https://panel.example.com',
        'https://panel.example.com:8443',
        'http://localhost:3000',
      ]);
    });
  });
});
