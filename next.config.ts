import path from 'path';
import type { NextConfig } from 'next';
import packageJson from './package.json';
import { withSentryConfig } from '@sentry/nextjs/config';

// Dev-only allowance so impeccable live mode can load.
const IMPECCABLE_LIVE_DEV =
  process.env.NODE_ENV === 'development' ? ' http://localhost:8400' : '';

// PWA (docs/pwa.md, app/lib/pwa/config.ts): off for local builds unless NEXT_PUBLIC_PWA_ENABLED=1.
// Dockerfile sets NEXT_PUBLIC_PWA_ENABLED=1 for VPS deploys.
// Rollback: NEXT_PUBLIC_PWA_ENABLED=0 + redeploy; the kill switch then removes the worker.
// Inlined at build time, so changing it needs a redeploy.
const PWA_ENABLED = process.env.NEXT_PUBLIC_PWA_ENABLED ?? '0';

const nextConfig: NextConfig = {
  // Standalone output for Docker/Dokploy VPS deployments.
  output: 'standalone',
  env: {
    NEXT_PUBLIC_PWA_ENABLED: PWA_ENABLED,
    // Commit of this build, compared with /api/version so an open PWA spots a newer deploy
    // (hotfixes without a version bump included). Empty when Docker does not pass it.
    NEXT_PUBLIC_BUILD_ID: (
      process.env.BUILD_COMMIT_SHA ||
      process.env.SOURCE_COMMIT ||
      ''
    ).slice(0, 7),
    // Version of this build: the same comparison when no commit is passed (the VPS builds).
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  turbopack: {
    root: path.resolve(__dirname, __dirname.includes('.claude') ? '../../..' : '.'),
    rules: {
      // Imported as a string by app/lib/changelog-source.ts (footer version badge and
      // /nouveautes): bundled at build time so standalone deploys always have it.
      'CHANGELOG.md': { type: 'text' },
    },
  },
  devIndicators: false,
  // pdf.js inside pdf-parse loads @napi-rs/canvas (DOMMatrix polyfill) at runtime; bundling breaks that.
  serverExternalPackages: ['pdf-parse'],
  // pdf.js loads @napi-rs/canvas (createRequire) and its fake worker (dynamic import) at runtime, which file tracing
  // misses: ship both with the import page.
  outputFileTracingIncludes: {
    '/admin/events/import': ['./node_modules/@napi-rs/canvas*/**', './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'],
  },
  images: {
    // AVIF first, WebP for browsers without it (the Accept header decides). Optimized renditions stay
    // a week in the cache instead of Next's 4 hours: the sources are content-addressed (Cloudinary,
    // Google, Firebase) or ship with a deploy, and the cache starts empty with every container.
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 7,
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
        // Season videos: a new cut takes a new file name (app/lib/year-video.ts).
        source: '/films/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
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
              `default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'${IMPECCABLE_LIVE_DEV}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' https:${IMPECCABLE_LIVE_DEV}; frame-src 'self' https://www.komoot.com https://www.komoot.fr https://account.komoot.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self';`,
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
      {
        // PWA service worker (docs/pwa.md). Last, so its CSP replaces the site-wide one above.
        // no-cache: every phone revalidates sw.js, so a fix or the kill switch spreads on next visit.
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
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

  // Smaller client bundle: drop the SDK's debug logging and the replay iframe / shadow-DOM
  // capture code (replay itself stays, loaded lazily in instrumentation-client.ts).
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
  },

  // Upload a larger set of source maps for prettier stack traces
  widenClientFileUpload: true,
});
