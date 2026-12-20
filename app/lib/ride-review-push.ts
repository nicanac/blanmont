/**
 * The day after a club ride, a web push to each member who rode it (app/lib/ride-review rules):
 * « Comment était le parcours de samedi ? », while one of its traces is still unreviewed.
 * Triggered by the scheduled cron /api/cron/ride-review-push (VPS crontab).
 *
 * Once per ride and member: the send is claimed in `ride-review-push/<eventId>/<memberId>`
 * (docs/database.md) in a transaction before it leaves, so a second run sends nothing; a send
 * that failed on every device gives the claim back for the next run.
 */
import type { Database } from 'firebase-admin/database';
import { vapidServerConfig } from './push/config';
import { recordPushNotification } from './push/history';
import { rideReviewMessage } from './push/messages';
import { sendPushToMember } from './push/send';
import { pollRespondentsForRide } from './poll-attendance-loader';
import {
  DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY,
  memberRodeRide,
  reviewableRideTraces,
  rideDayLabel,
  rideReviewPushTtlSeconds,
} from './ride-review';
import { rideReviewTraces } from './ride-review-loader';
import { withMemberIds, type MemberIdentity } from './ride-members';
import type { PollPrefillRecord } from './poll-attendance';
import type { CalendarEvent } from '../types';

/** RTDB node of the « already asked » markers. */
export const RIDE_REVIEW_PUSH_NODE = 'ride-review-push';

/** Stored at `ride-review-push/<eventId>/<memberId>`. */
export interface RideReviewPushRecord {
  at: string;
  /** Devices the push reached (0: the member has none that receives the « avis » topic). */
  devices?: number;
}

export interface RideReviewPushOutcome {
  status: 'done' | 'no-trace' | 'not-configured';
  /** Members who rode it (checked in, or « présent » in the poll before the check-in list). */
  riders: number;
  /** Riders whose devices got the push. */
  notified: number;
  /** Riders asked before (marker found). */
  alreadySent: number;
  /** Riders who already reviewed every trace of the ride. */
  reviewed: number;
  /** Riders with no device receiving the topic: marked, nothing sent. */
  noDevice: number;
  /** Riders whose every device failed: claim given back. */
  failed: number;
}

type RideEvent = Pick<
  CalendarEvent,
  'id' | 'isoDate' | 'location' | 'gpxUrl' | 'traceId' | 'traceLabel' | 'extraTraces'
>;

const CHUNK = 10;

/** Pushes the review request of one ride to its riders. Never throws for an expected situation. */
export async function sendRideReviewPushes(
  db: Database,
  event: RideEvent,
  now: Date = new Date(),
  /** Weekday the review request closes on (/admin/settings): the push waits until then. */
  closeWeekday: number = DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY
): Promise<RideReviewPushOutcome> {
  const outcome: RideReviewPushOutcome = {
    status: 'done',
    riders: 0,
    notified: 0,
    alreadySent: 0,
    reviewed: 0,
    noDevice: 0,
    failed: 0,
  };
  if (reviewableRideTraces(event).length === 0) return { ...outcome, status: 'no-trace' };
  if (!vapidServerConfig()) return { ...outcome, status: 'not-configured' };

  const [attendanceSnap, respondents, markersSnap, membersSnap] = await Promise.all([
    db.ref(`attendance/${event.id}`).once('value'),
    pollRespondentsForRide(event.isoDate),
    db.ref(`${RIDE_REVIEW_PUSH_NODE}/${event.id}`).once('value'),
    db.ref('members').once('value'),
  ]);
  const members = Object.entries(
    (membersSnap.val() ?? {}) as Record<string, Partial<MemberIdentity> | null>
  ).map(([id, m]): MemberIdentity => ({ ...m, id: m?.id || id, name: m?.name || '' }));
  // Sheet check-ins carry /leaderboard ids: re-keyed to the member's id, where the devices are.
  const attendance = withMemberIds(
    attendanceSnap.val() as {
      members?: Record<string, unknown>;
      pollPrefill?: PollPrefillRecord;
    } | null,
    members
  );
  const respondentIds = respondents.map((r) => r.memberId);
  const markers = (markersSnap.val() ?? {}) as Record<string, RideReviewPushRecord>;

  const riders = [...new Set([...Object.keys(attendance?.members ?? {}), ...respondentIds])].filter(
    (memberId) => memberRodeRide(memberId, attendance, respondentIds)
  );
  outcome.riders = riders.length;
  const devices = { recipients: 0, sent: 0, failed: 0, removed: 0 };
  const at = now.toISOString();
  const ttlSeconds = rideReviewPushTtlSeconds(event.isoDate, now, closeWeekday);

  const askRider = async (memberId: string): Promise<void> => {
    if (markers[memberId]) {
      outcome.alreadySent += 1;
      return;
    }
    const pending = (await rideReviewTraces(event, memberId)).filter((t) => !t.existing);
    if (pending.length === 0) {
      outcome.reviewed += 1;
      return;
    }

    const marker = db.ref(`${RIDE_REVIEW_PUSH_NODE}/${event.id}/${memberId}`);
    const claimed = await marker.transaction((current: RideReviewPushRecord | null) =>
      current ? undefined : { at }
    );
    if (!claimed.committed) {
      outcome.alreadySent += 1;
      return;
    }

    const result = await sendPushToMember(
      'avis',
      rideReviewMessage({ isoDate: event.isoDate, traces: pending }),
      memberId,
      { ttlSeconds }
    ).catch((error: unknown) => {
      console.error(`[ride-review-push] ${event.id} / ${memberId} failed:`, error);
      return null;
    });
    if (result && !result.skipped) {
      devices.recipients += result.recipients;
      devices.sent += result.sent;
      devices.failed += result.failed;
      devices.removed += result.removed;
    }
    if (!result || result.skipped || (result.sent === 0 && result.failed > 0)) {
      await marker.remove().catch(() => {});
      outcome.failed += 1;
      return;
    }

    await marker.set({ at, devices: result.sent } satisfies RideReviewPushRecord).catch(() => {});
    if (result.sent > 0) outcome.notified += 1;
    else outcome.noDevice += 1;
  };

  for (let i = 0; i < riders.length; i += CHUNK) {
    await Promise.all(riders.slice(i, i + CHUNK).map(askRider));
  }

  // One line per ride in the back office history (not one per member).
  if (devices.recipients > 0) {
    const day = rideDayLabel(event.isoDate);
    await recordPushNotification({
      topic: 'avis',
      title: `Comment était le parcours de ${day.split(' ')[0]} ?`,
      body: `Sortie du ${day}${event.location ? ` · ${event.location}` : ''} : ${outcome.notified} membre${
        outcome.notified > 1 ? 's' : ''
      } invité${outcome.notified > 1 ? 's' : ''} à noter le parcours.`,
      url: '/',
      status: devices.sent === 0 && devices.failed > 0 ? 'failed' : 'sent',
      kind: 'auto',
      at,
      recipients: devices.recipients,
      sent: devices.sent,
      failed: devices.failed,
      removed: devices.removed,
      actor: 'Automatique',
    });
  }
  return outcome;
}
