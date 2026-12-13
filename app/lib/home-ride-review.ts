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
import type { RideKudosBallot } from './ride-kudos';
import type { EventAttendance } from './firebase/attendance';
import type { CalendarEvent } from '../types';

export interface HomeRideReview {
  /** Questions left, newest ride first, without those passed with « Pas cette fois ». */
  pending: RideReviewRequest[];
  /** What the riders said of the newest ride still in its window (shown once nothing is left). */
  feedback: RideFeedbackSummary | null;
  /**
   * The member's « Coureur du jour » ballot for the `feedback` ride, voted or not (« Pas cette
   * fois » included): the « Retours » card offers the vote, or « Changer mon vote ». Absent when
   * they did not ride it or rode alone.
   */
  ballot?: RideKudosBallot;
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
  const newest = feedback[0] ?? null;
  const review: HomeRideReview = {
    pending: withoutSkippedQuestions(pendingRideReviews(requests), skipped),
    feedback: newest,
  };
  const ballot = newest ? requests.find((r) => r.eventId === newest.eventId)?.kudos : undefined;
  if (ballot) review.ballot = ballot;
  return review;
}
