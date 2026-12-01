import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: { serverActions: { bodySizeLimit: '16mb' } },
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  images: { unoptimized: true },
};

export default nextConfig;
