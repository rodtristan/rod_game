import path from 'node:path';
import type { NextConfig } from 'next';

// API rod_game: /api/gw/* di-rewrite ke API (/api/v1/*) oleh edge Vercel — tanpa fungsi perantara (lebih cepat dari BFF),
// cookie sesi tetap first-party & httpOnly. Lokal: API_URL=http://localhost:4000.
const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve(__dirname) },
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { optimizePackageImports: ['lucide-react', 'three'] },
  async rewrites() {
    return [{ source: '/api/gw/:path*', destination: `${API_URL}/api/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
