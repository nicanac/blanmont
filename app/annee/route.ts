import { NextResponse } from 'next/server';
import { SITE_URL } from '@/app/constants/site';
import { defaultReviewYear } from '@/app/lib/year-review';

/**
 * /annee opens the season being told: the current one, or last year's during January.
 * A route handler, so the redirect is a real 307 (a page would stream under the root loading UI).
 * Uses SITE_URL instead of request.url so standalone Docker behind a proxy never emits 0.0.0.0:3000.
 */
export const dynamic = 'force-dynamic';

export function GET(): NextResponse {
  return NextResponse.redirect(new URL(`/annee/${defaultReviewYear()}`, SITE_URL), 307);
}
