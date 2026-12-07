/**
 * Post-ride review request: after a club ride, the members who rode it are asked to review
 * its trace(s) with the route-sheet review (stars + comment on /traces/[id]).
 * Pure rules here; app/lib/ride-review-loader.ts reads Firebase.
 */
import { SITE_URL } from '../constants/site';
import { addDaysIso } from './poll-selection';
import { rideTraces } from './ride-traces';
import type { PollPrefillRecord } from './poll-attendance';
import type { CalendarEvent, Feedback } from '../types';

/** Days a ride stays on the member's home after it, the day of the ride excluded. */
export const RIDE_REVIEW_WINDOW_DAYS = 7;

/** Public site origin used in the WhatsApp text (app/constants/site, like every absolute link). */
export const SITE_ORIGIN = SITE_URL;

/** One trace of a ride the member can review. */
export interface RideReviewTrace {
  traceId: string;
  /** Catalog name of the trace ("Boucle de la Hesbaye"). */
  name: string;
  /** Who rode it on that day ("GR1"), when the ride had several traces. */
  label?: string;
  distanceKm?: number;
  elevationM?: number;
  /** The member's own review of this trace, when there is one. */
  existing: Feedback | null;
}

/** A ride the member rode, with its traces to review. */
export interface RideReviewRequest {
  eventId: string;
  isoDate: string;
  location: string;
  traces: RideReviewTrace[];
}

/**
 * True from the day after the ride and for RIDE_REVIEW_WINDOW_DAYS days: a Saturday ride is
 * asked about from Sunday to the next Saturday, when the next weekend takes over.
 */
export function inRideReviewWindow(isoDate: string, todayIso: string): boolean {
  if (!isoDate || !todayIso) return false;
  return isoDate < todayIso && addDaysIso(isoDate, RIDE_REVIEW_WINDOW_DAYS) >= todayIso;
}

/**
 * Did the member ride it? Same rule as the calendar's "Peloton au départ" list
 * (calendarAttendees): once the captain ran the poll pre-check the check-in list is final,
 * before that a "present" poll answer counts too.
 */
export function memberRodeRide(
  memberId: string,
  attendance:
    | { members?: Record<string, unknown>; pollPrefill?: PollPrefillRecord }
    | null
    | undefined,
  pollRespondentIds: readonly string[]
): boolean {
  if (!memberId) return false;
  if (attendance?.members && memberId in attendance.members) return true;
  if (attendance?.pollPrefill) return false;
  return pollRespondentIds.includes(memberId);
}

/** Catalog traces of a ride (only those have a route sheet to review), once each, main first. */
export function reviewableRideTraces(
  event: Pick<CalendarEvent, 'gpxUrl' | 'traceId' | 'traceLabel' | 'extraTraces'>
): { traceId: string; label?: string }[] {
  const seen = new Set<string>();
  const result: { traceId: string; label?: string }[] = [];
  for (const t of rideTraces(event)) {
    if (!t.traceId || seen.has(t.traceId)) continue;
    seen.add(t.traceId);
    result.push(t.label ? { traceId: t.traceId, label: t.label } : { traceId: t.traceId });
  }
  return result;
}

/** Cookie listing the rides the member closed with "Pas cette fois" on the home strip. */
export const RIDE_REVIEW_SKIP_COOKIE = 'ride-review-skip';
const MAX_SKIPPED_RIDES = 12;
const RIDE_ID = /^[\w-]{1,80}$/;

/** Event ids from the skip cookie; junk values are dropped. */
export function parseSkippedRides(value: string | undefined | null): string[] {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(',')
        .map((v) => v.trim())
        .filter((v) => RIDE_ID.test(v))
    ),
  ].slice(0, MAX_SKIPPED_RIDES);
}

/** Cookie value for these ids, newest first, capped so it never grows. */
export function serializeSkippedRides(ids: readonly string[]): string {
  return parseSkippedRides(ids.join(',')).join(',');
}

/** Traces of the requests the member has not reviewed yet. */
export function pendingRideReviews(requests: readonly RideReviewRequest[]): RideReviewRequest[] {
  return requests
    .map((r) => ({ ...r, traces: r.traces.filter((t) => !t.existing) }))
    .filter((r) => r.traces.length > 0);
}

const DAY_FORMAT = new Intl.DateTimeFormat('fr-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "samedi 5 décembre" for an ISO date. */
export function rideDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return DAY_FORMAT.format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * WhatsApp text an admin posts in the club group after a ride: one link per trace, straight
 * to its route sheet where the review form is. `*bold*` is WhatsApp markup.
 */
export function buildRideReviewShareMessage({
  isoDate,
  location,
  traces,
  origin = SITE_ORIGIN,
}: {
  isoDate: string;
  location?: string;
  traces: readonly { traceId: string; name: string; label?: string }[];
  origin?: string;
}): string {
  const day = rideDayLabel(isoDate);
  const lines = [
    `*Sortie du ${day}*${location ? ` · ${location}` : ''}`,
    '',
    traces.length > 1
      ? 'Vous avez roulé ? Notez le parcours que vous avez suivi, en deux minutes :'
      : 'Vous avez roulé ? Notez le parcours, en deux minutes :',
    '',
    ...traces.map(
      (t) =>
        `• ${t.label ? `${t.label} · ` : ''}${t.name}\n${origin}/traces/${t.traceId}#feedback-form`
    ),
    '',
    'Revêtement, circulation, côtes à connaître : vos avis aident à choisir les prochains parcours.',
  ];
  return lines.join('\n');
}
