import { NextResponse } from 'next/server';
import { getCurrentVersion } from '@/app/lib/changelog-source';

export const dynamic = 'force-dynamic';

/** Live version and build of the server, so an open PWA can detect a newer deploy. */
export function GET(): NextResponse {
  const { version } = getCurrentVersion();
  const rawSha = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.BUILD_COMMIT_SHA ||
    process.env.SOURCE_COMMIT ||
    ''
  ).trim();
  const buildId = rawSha ? rawSha.slice(0, 7) : null;
  return NextResponse.json(
    { version, buildId },
    // Never let a CDN, the browser or the iOS web view answer from a stale copy.
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
  );
}
