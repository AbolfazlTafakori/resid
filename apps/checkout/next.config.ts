import type { NextConfig } from 'next';

const extraConnectSrc = process.env.NEXT_PUBLIC_API_ORIGIN
  ? ` ${process.env.NEXT_PUBLIC_API_ORIGIN.trim()}`
  : '';

const apiInternalUrl = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');

const cspValue = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  `connect-src 'self'${extraConnectSrc}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT_STANDALONE === 'true' ? { output: 'standalone' as const } : {}),
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  images: { unoptimized: true },
  transpilePackages: ['@resid/shared'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  async rewrites() {
    return [
      { source: '/brand/:path*', destination: `${apiInternalUrl}/brand/:path*` },
      { source: '/dl/:path*', destination: `${apiInternalUrl}/dl/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
      {
        // Payment pages get a stricter policy with a per-request nonce in src/middleware.ts.
        source: '/((?!p/).*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspValue },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
