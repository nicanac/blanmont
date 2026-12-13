/**
 * The post-ride card of the home cover and of /mon-tableau (app/components/home/RideReviewSlot):
 * what the signed-in member still has to answer about the rides in their review window (the
 * « Coureur du jour » vote and the trace reviews), else what the riders said of the newest one.
 * One loader for both pages, so the phone app never misses what the website asks.
 */
import { cookies } from 'next/headers';
import { getRideReviewSettings } from './firebase/ride-review-settings';
import { rideFeedbackFor, rideReviewRequestsFor } from './ride-review-loader';
import {
  RIDE_REVIEW_SKIP_COOKIE,
  parseSkippedQuestions,
  pendingRideReviews,
  withoutSkippedQuestions,
  type RideFeedbackSummary,
  type RideReviewRequest,
} from './ride-review';
import type { EventAttendance } from './firebase/attendance';
import type { CalendarEvent } from '../types';

export interface HomeRideReview {
  /** Questions left, newest ride first, without those passed with « Pas cette fois ». */
  pending: RideReviewRequest[];
  /** What the riders said of the newest ride still in its window (shown once nothing is left). */
  feedback: RideFeedbackSummary | null;
}

const NOTHING: HomeRideReview = { pending: [], feedback: null };

/** Members only: an empty card for guests. Never throws (the loaders already swallow errors). */
export async function loadHomeRideReview(
  memberId: string | null | undefined,
  events: readonly CalendarEvent[],
  attendance: readonly Pick<EventAttendance, 'eventId' | 'members' | 'pollPrefill'>[],
  todayIso: string
): Promise<HomeRideReview> {
  if (!memberId) return NOTHING;
  const { closeWeekday } = await getRideReviewSettings();
  const [requests, feedback, jar] = await Promise.all([
    rideReviewRequestsFor(memberId, events, attendance, todayIso, closeWeekday),
    rideFeedbackFor(events, todayIso, closeWeekday),
    cookies(),
  ]);
  const skipped = parseSkippedQuestions(jar.get(RIDE_REVIEW_SKIP_COOKIE)?.value);
  return {
    pending: withoutSkippedQuestions(pendingRideReviews(requests), skipped),
    feedback: feedback[0] ?? null,
  };
}
