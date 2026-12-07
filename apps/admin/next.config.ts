import type { NextConfig } from 'next';

const apiInternalUrl = (process.env.API_BASE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT_STANDALONE === 'true' ? { output: 'standalone' as const } : {}),
  images: { unoptimized: true },
  transpilePackages: ['@resid/shared'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  async rewrites() {
    return [
      { source: '/brand/:path*', destination: `${apiInternalUrl}/brand/:path*` },
      { source: '/dl/:path*', destination: `${apiInternalUrl}/dl/:path*` },
    ];
  },
};

export default nextConfig;
