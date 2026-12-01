import path from 'path';
import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

// Dev-only allowance so impeccable live mode can load.
const IMPECCABLE_LIVE_DEV =
  process.env.NODE_ENV === 'development' ? ' http://localhost:8400' : '';

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname, __dirname.includes('.claude') ? '../../..' : '.'),
    rules: {
      // Imported as a string by app/lib/changelog-source.ts (footer version badge and
      // /nouveautes): bundled at build time because Vercel does not ship the file itself.
      'CHANGELOG.md': { type: 'text' },
    },
  },
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'photos.app.goo.gl',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: 'www.komoot.com',
      },
      {
        protocol: 'https',
        hostname: '**.komoot.com',
      },
      {
        protocol: 'https',
        hostname: 'www.komoot.fr',
      },
      {
        protocol: 'https',
        hostname: 'www.komoot.de',
      },
      {
        protocol: 'https',
        hostname: 'photos.komoot.de',
      },
      {
        protocol: 'https',
        hostname: '**.komoot.net',
      },
      {
        protocol: 'https',
        hostname: 'tourpic-vector.maps.komoot.net',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/carte/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              `default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'${IMPECCABLE_LIVE_DEV}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' https:${IMPECCABLE_LIVE_DEV}; frame-src 'self' https://www.komoot.com https://www.komoot.fr https://account.komoot.com;`,
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // Upload a larger set of source maps for prettier stack traces
  widenClientFileUpload: true,
});
