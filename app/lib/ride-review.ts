/**
 * Post-ride review request: after a club ride, the members who rode it are asked to review
 * its trace(s) with the route-sheet review (stars + comment on /traces/[id]).
 * Pure rules here; app/lib/ride-review-loader.ts reads Firebase.
 */
import { SITE_URL } from '../constants/site';
import { addDaysIso } from './poll-selection';
import { rideTraces } from './ride-traces';
import type { PollPrefillRecord } from './poll-attendance';
import type { RideKudosBallot, RideKudosResult } from './ride-kudos';
import type { CalendarEvent, Feedback } from '../types';

/** Weekday names, JS order (0 = Sunday), for the admin setting and its hint. */
export const WEEKDAY_NAMES_FR = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
] as const;

/** Default closing weekday of a ride's review request: Thursday (a Saturday ride is open five days). */
export const DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY = 4;

/** Weekday (0 = Sunday) of an ISO date, calendar only. */
function weekdayOfIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** A closing weekday the rules accept (0–6), the default otherwise. */
export function normalizeCloseWeekday(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6
    ? value
    : DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY;
}

/**
 * Last day (ISO) a ride's review request stays open: the first `closeWeekday` after the day the
 * push goes out (the day after the ride), so every ride gets at least a full day after it.
 * Thursday: a Saturday ride closes on the next Thursday, a Wednesday ride on the Thursday of the
 * week after (never the morning after its push).
 */
export function rideReviewCloseDate(
  isoDate: string,
  closeWeekday: number = DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY
): string {
  const askedOn = addDaysIso(isoDate, 1);
  const days = (normalizeCloseWeekday(closeWeekday) - weekdayOfIso(askedOn) + 7) % 7 || 7;
  return addDaysIso(askedOn, days);
}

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
  /** Catalog traces of the ride ([] when it has none: the request is then the vote alone). */
  traces: RideReviewTrace[];
  /** « Coureur du jour » ballot (app/lib/ride-kudos), when other members rode it too. */
  kudos?: RideKudosBallot;
}

/** Brussels offset from UTC at `instant`, in minutes (60 in winter, 120 in summer). */
function brusselsOffsetMinutes(instant: Date): number {
  const name = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Brussels',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value;
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name ?? '');
  if (!match) return 60;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * Seconds a push asking about the ride may wait on a phone that is off: until the end of its
 * closing day in Brussels (midnight), at least one hour.
 */
export function rideReviewPushTtlSeconds(
  isoDate: string,
  now: Date,
  closeWeekday: number = DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY
): number {
  const [y, m, d] = rideReviewCloseDate(isoDate, closeWeekday).split('-').map(Number);
  const midnightUtc = Date.UTC(y, m - 1, d + 1);
  const closesAt = midnightUtc - brusselsOffsetMinutes(new Date(midnightUtc)) * 60_000;
  return Math.max(3600, Math.floor((closesAt - now.getTime()) / 1000));
}

/**
 * True from the day after the ride until its closing day included (rideReviewCloseDate, the
 * weekday set in /admin/settings): by default a Saturday ride is asked about from Sunday to
 * the next Thursday.
 */
export function inRideReviewWindow(
  isoDate: string,
  todayIso: string,
  closeWeekday: number = DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY
): boolean {
  if (!isoDate || !todayIso) return false;
  return isoDate < todayIso && rideReviewCloseDate(isoDate, closeWeekday) >= todayIso;
}

/**
 * Did the member ride it? Same rule as the calendar's "Peloton au départ" list of a finished
 * ride (calendarAttendees): once the captain ran the poll pre-check the check-in list is final,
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

/**
 * Cookie listing the questions of the post-ride card the member passed with "Pas cette fois"
 * (a vote `kudos:<eventId>`, a trace review `trace:<eventId>:<traceId>`), so a passed question
 * stays passed and the others still come. v2: the first cookie held whole rides, so one
 * "Pas cette fois" on a route review also hid that ride's « Coureur du jour » vote; it is no
 * longer read.
 */
export const RIDE_REVIEW_SKIP_COOKIE = 'ride-review-skip-v2';
const MAX_SKIPPED_QUESTIONS = 20;
const QUESTION_KEY = /^(kudos:[\w-]{1,80}|trace:[\w-]{1,80}:[\w-]{1,80})$/;

/** Key of a ride's « Coureur du jour » question. */
export const kudosQuestionKey = (eventId: string): string => `kudos:${eventId}`;

/** Key of the review question of one trace of a ride. */
export const traceQuestionKey = (eventId: string, traceId: string): string =>
  `trace:${eventId}:${traceId}`;

/** Question keys from the skip cookie; junk values are dropped. */
export function parseSkippedQuestions(value: string | undefined | null): string[] {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(',')
        .map((v) => v.trim())
        .filter((v) => QUESTION_KEY.test(v))
    ),
  ].slice(0, MAX_SKIPPED_QUESTIONS);
}

/** Cookie value for these keys, newest first, capped so it never grows. */
export function serializeSkippedQuestions(keys: readonly string[]): string {
  return parseSkippedQuestions(keys.join(',')).join(',');
}

/** The requests without the questions passed with "Pas cette fois"; rides left empty are dropped. */
export function withoutSkippedQuestions(
  requests: readonly RideReviewRequest[],
  skipped: readonly string[]
): RideReviewRequest[] {
  if (skipped.length === 0) return [...requests];
  const passed = new Set(skipped);
  return requests
    .map((r) => {
      const { kudos, ...rest } = r;
      const kept: RideReviewRequest = {
        ...rest,
        traces: r.traces.filter((t) => !passed.has(traceQuestionKey(r.eventId, t.traceId))),
      };
      if (kudos && !passed.has(kudosQuestionKey(r.eventId))) kept.kudos = kudos;
      return kept;
    })
    .filter((r) => r.traces.length > 0 || r.kudos);
}

/** One review comment shown on the home: the words, who wrote them, the stars given. */
export interface RideFeedbackComment {
  author?: string;
  rating: number;
  text: string;
}

/** What the riders said of one trace of a ride, since the ride. */
export interface RideFeedbackTrace {
  traceId: string;
  name: string;
  /** Who rode it on that day ("GR1"), when the ride had several traces. */
  label?: string;
  count: number;
  /** Mean of the ratings, one decimal. */
  average: number;
  /** Newest first, comments only (a bare rating has no text). */
  comments: RideFeedbackComment[];
}

/** The feedback of a ride, for the home during its review window. */
export interface RideFeedbackSummary {
  eventId: string;
  isoDate: string;
  location: string;
  /** Traces that got at least one review ([] when only the vote has answers). */
  traces: RideFeedbackTrace[];
  /** « Coureur du jour » so far, once somebody voted. */
  riderOfTheDay?: RideKudosResult;
}

/** Comments kept per trace and shown on the home strip (one, then up to this many); the route sheet has the rest. */
export const RIDE_FEEDBACK_MAX_COMMENTS = 5;

/** Day (ISO) a review was last written: its update, else its creation. */
function reviewDay(f: Pick<Feedback, 'createdAt' | 'updatedAt'>): string {
  return (f.updatedAt || f.createdAt || '').slice(0, 10);
}

/**
 * The reviews of a trace that answer a ride: those written on the ride's day or after
 * (a review of an earlier outing of the same trace is not feedback on this one). Count,
 * mean rating and the newest comments; null when nobody has answered yet.
 */
export function summarizeRideFeedback(
  feedback: readonly Pick<Feedback, 'rating' | 'comment' | 'memberName' | 'createdAt' | 'updatedAt'>[],
  rideIso: string
): Pick<RideFeedbackTrace, 'count' | 'average' | 'comments'> | null {
  const answers = feedback
    .filter((f) => Number.isFinite(f.rating) && f.rating >= 1 && reviewDay(f) >= rideIso)
    .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  if (answers.length === 0) return null;
  const mean = answers.reduce((sum, f) => sum + f.rating, 0) / answers.length;
  const comments = answers
    .filter((f) => f.comment?.trim())
    .slice(0, RIDE_FEEDBACK_MAX_COMMENTS)
    .map((f): RideFeedbackComment => {
      const item: RideFeedbackComment = { rating: f.rating, text: f.comment.trim() };
      if (f.memberName) item.author = f.memberName;
      return item;
    });
  return { count: answers.length, average: Math.round(mean * 10) / 10, comments };
}

/**
 * What the member still has to answer: the traces not reviewed yet and the « Coureur du jour »
 * vote not cast yet. Rides with nothing left are dropped.
 */
export function pendingRideReviews(requests: readonly RideReviewRequest[]): RideReviewRequest[] {
  return requests
    .map((r) => {
      const { kudos, ...rest } = r;
      const pending: RideReviewRequest = { ...rest, traces: r.traces.filter((t) => !t.existing) };
      if (kudos && !kudos.mine) pending.kudos = kudos;
      return pending;
    })
    .filter((r) => r.traces.length > 0 || r.kudos);
}

/** The rider(s) of the day shown above the questions left, with the day of their ride. */
export interface RiderOfTheDayLead {
  eventId: string;
  isoDate: string;
  result: RideKudosResult;
}

/**
 * The rider of the day to show on the home card while trace reviews are still asked: the newest
 * ride's vote count (RideFeedbackSummary.riderOfTheDay), else it waited behind every question.
 * Null while that ride's vote is itself still among the member's questions, so the early leader
 * does not steer their vote (same rule as rideKudosView), and while nobody has voted. Pure.
 */
export function riderOfTheDayLead(
  pending: readonly RideReviewRequest[],
  feedback: RideFeedbackSummary | null | undefined
): RiderOfTheDayLead | null {
  const result = feedback?.riderOfTheDay;
  if (!feedback || !result || result.winners.length === 0) return null;
  if (pending.some((r) => r.eventId === feedback.eventId && r.kudos)) return null;
  return { eventId: feedback.eventId, isoDate: feedback.isoDate, result };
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
    '',
    `Et votez pour le *coureur du jour* : l’équipier qui a fait la sortie. Sur ${origin}`,
  ];
  return lines.join('\n');
}
