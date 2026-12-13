'use server';

import { cookies } from 'next/headers';
import { getSessionUser } from '../lib/auth/session';
import { getCalendarEvents } from '../lib/firebase/calendar';
import { rideReviewTraces } from '../lib/ride-review-loader';
import {
  RIDE_REVIEW_SKIP_COOKIE,
  parseSkippedQuestions,
  serializeSkippedQuestions,
  type RideReviewTrace,
} from '../lib/ride-review';

/**
 * Server Action: the catalog traces of a ride with the signed-in member's own review of each,
 * for the calendar drawer (the calendar page is cached, so this is read when it opens).
 * Empty for guests and for rides without a catalog trace.
 */
export async function getRideTraceReviewsAction(eventId: string): Promise<RideReviewTrace[]> {
  const session = await getSessionUser();
  if (!session || !eventId) return [];
  try {
    const event = (await getCalendarEvents()).find((e) => e.id === eventId);
    return event ? await rideReviewTraces(event, session.id) : [];
  } catch (error) {
    console.error('Failed to load the ride traces to review:', error);
    return [];
  }
}

/**
 * Server Action: "Pas cette fois" on the post-ride card, for one question (`kudos:<eventId>` or
 * `trace:<eventId>:<traceId>`, app/lib/ride-review). Remembered in a cookie so that question
 * stays passed on the next visits, with no flash before hydration; the others still come.
 */
export async function skipRideReviewAction(questionKey: string): Promise<void> {
  const session = await getSessionUser();
  if (!session || !questionKey) return;
  const store = await cookies();
  const skipped = parseSkippedQuestions(store.get(RIDE_REVIEW_SKIP_COOKIE)?.value);
  store.set(RIDE_REVIEW_SKIP_COOKIE, serializeSkippedQuestions([questionKey, ...skipped]), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 21,
  });
}
