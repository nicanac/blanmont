import { NextResponse, type NextRequest } from 'next/server';
import { defaultReviewYear } from '@/app/lib/year-review';

/**
 * /annee opens the season being told: the current one, or last year's during January.
 * A route handler, so the redirect is a real 307 (a page would stream under the root loading UI).
 */
export const dynamic = 'force-dynamic';

export function GET(request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(`/annee/${defaultReviewYear()}`, request.url), 307);
}
