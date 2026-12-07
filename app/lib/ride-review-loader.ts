/**
 * Server side of the post-ride review request (app/lib/ride-review): which recent rides the
 * member rode and their traces, with the member's own review of each. Admin SDK reads.
 */
import { getFeedbackForTrace } from './firebase/feedback';
import { getTrace } from './firebase/traces';
import { pollRespondentsForRide } from './poll-attendance-loader';
import {
  inRideReviewWindow,
  memberRodeRide,
  reviewableRideTraces,
  type RideReviewRequest,
  type RideReviewTrace,
} from './ride-review';
import type { EventAttendance } from './firebase/attendance';
import type { CalendarEvent } from '../types';

/** The catalog traces of a ride with the member's own review of each; unknown traces are left out. */
export async function rideReviewTraces(
  event: Pick<CalendarEvent, 'gpxUrl' | 'traceId' | 'traceLabel' | 'extraTraces'>,
  memberId: string
): Promise<RideReviewTrace[]> {
  const traces = await Promise.all(
    reviewableRideTraces(event).map(async ({ traceId, label }): Promise<RideReviewTrace | null> => {
      const [trace, feedback] = await Promise.all([
        getTrace(traceId),
        getFeedbackForTrace(traceId),
      ]);
      if (!trace) return null;
      const item: RideReviewTrace = {
        traceId,
        name: trace.name,
        existing: feedback.find((f) => f.memberId === memberId) ?? null,
      };
      if (label) item.label = label;
      if (Number.isFinite(trace.distance) && trace.distance > 0) item.distanceKm = trace.distance;
      if (trace.elevation && trace.elevation > 0) item.elevationM = trace.elevation;
      return item;
    })
  );
  return traces.filter((t): t is RideReviewTrace => t !== null);
}

/**
 * Rides still open for review (until their closing weekday, /admin/settings) the member rode (checked in, or "present" in
 * the poll), newest first, each with its reviewable traces. Never throws: the home page must
 * render without it.
 */
export async function rideReviewRequestsFor(
  memberId: string,
  events: readonly CalendarEvent[],
  attendance: readonly Pick<EventAttendance, 'eventId' | 'members' | 'pollPrefill'>[],
  todayIso: string,
  closeWeekday?: number
): Promise<RideReviewRequest[]> {
  if (!memberId) return [];
  const recent = events
    .filter(
      (e) =>
        inRideReviewWindow(e.isoDate, todayIso, closeWeekday) && reviewableRideTraces(e).length > 0
    )
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  if (recent.length === 0) return [];

  try {
    const byEvent = new Map(attendance.map((a) => [a.eventId, a]));
    const requests = await Promise.all(
      recent.map(async (event): Promise<RideReviewRequest | null> => {
        const respondents = await pollRespondentsForRide(event.isoDate);
        const rode = memberRodeRide(
          memberId,
          byEvent.get(event.id),
          respondents.map((r) => r.memberId)
        );
        if (!rode) return null;
        const traces = await rideReviewTraces(event, memberId);
        if (traces.length === 0) return null;
        return { eventId: event.id, isoDate: event.isoDate, location: event.location, traces };
      })
    );
    return requests.filter((r): r is RideReviewRequest => r !== null);
  } catch (error) {
    console.error('Failed to load ride review requests:', error);
    return [];
  }
}
