import type { NextConfig } from 'next';

const extraConnectSrc = process.env.NEXT_PUBLIC_API_ORIGIN
  ? ` ${process.env.NEXT_PUBLIC_API_ORIGIN.trim()}`
  : '';

const apiInternalUrl = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
const framePreviewOrigins = process.env.PREVIEW_ALLOWED_ORIGINS?.trim() || 'http://localhost:3000';

const commonCspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https: http:",
  "font-src 'self' data:",
  `connect-src 'self'${extraConnectSrc}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
];

const cspValue = [...commonCspDirectives, "frame-ancestors 'none'"].join('; ');
const previewCspValue = [
  ...commonCspDirectives,
  `frame-ancestors 'self' ${framePreviewOrigins}`,
].join('; ');

const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT_STANDALONE === 'true' ? { output: 'standalone' as const } : {}),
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
        source: '/p/preview',
        headers: [
          { key: 'Content-Security-Policy', value: previewCspValue },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      {
        source: '/((?!p/preview).*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspValue },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
    ];
  },
};

export default nextConfig;
