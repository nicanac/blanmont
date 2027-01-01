/**
 * Server side of the end-of-event email (app/lib/event-end-mail): reads the ride, its attendance
 * and the weekend poll, mails the admins and road captains once, and remembers it in
 * `attendance/<eventId>/endMail`. Two triggers share it: the evening cron
 * (/api/cron/event-end-mail) and the "Terminer la sortie" button of Pointage Express
 * (POST /api/admin/attendance, action `end-event`).
 *
 * The send is claimed in a transaction before the mail leaves, so the cron and a captain pressing
 * the button at the same moment send one email. A failed send releases the claim.
 */
import type { Database } from 'firebase-admin/database';
import { getMembers } from './firebase/members';
import { withMemberIds } from './ride-members';
import type { AttendanceMember } from './firebase/attendance';
import {
  buildEventEndMessage,
  eventEndRecipients,
  type EndMailRecord,
  type EventEndMissing,
  type EventEndRider,
} from './event-end-mail';
import { sendMail, mailConfigured } from './mail/send';
import { pollRespondentsForRide } from './poll-attendance-loader';
import { prefilledMemberIds, type PollPrefillRecord } from './poll-attendance';

export type EventEndMailOutcome =
  | { status: 'sent'; recipients: number; riders: number; missing: number }
  | { status: 'already-sent'; at: string }
  | { status: 'nothing-to-check' }
  | { status: 'not-found' }
  | { status: 'not-configured' }
  | { status: 'no-recipient' }
  | { status: 'failed'; error: string };

export interface SendEventEndMailOptions {
  /** Who triggers it, for the marker ("cron" or a display name). */
  by: string;
  /** Send again even if the email already went out (the button's "Renvoyer"). */
  force?: boolean;
}

/**
 * Sends the end-of-event email of one ride. Never throws for an expected situation: the outcome
 * says what happened. Nothing is written unless the email is sent.
 */
export async function sendEventEndMail(
  db: Database,
  eventId: string,
  { by, force = false }: SendEventEndMailOptions
): Promise<EventEndMailOutcome> {
  const eventSnap = await db.ref(`calendar-events/${eventId}`).once('value');
  const event = (eventSnap.exists() ? eventSnap.val() : null) as {
    isoDate?: string;
    location?: string;
    departure?: string;
  } | null;
  if (!event || typeof event.isoDate !== 'string' || !event.isoDate) return { status: 'not-found' };

  const attendanceRef = db.ref(`attendance/${eventId}`);
  const attendanceSnap = await attendanceRef.once('value');
  const attendance = (attendanceSnap.val() ?? {}) as {
    members?: Record<string, AttendanceMember>;
    pollPrefill?: PollPrefillRecord;
    endMail?: EndMailRecord;
  };
  if (attendance.endMail && !force) return { status: 'already-sent', at: attendance.endMail.at };

  const [members, respondents] = await Promise.all([getMembers(), pollRespondentsForRide(event.isoDate)]);

  const ticked = Object.values(withMemberIds(attendance, members).members ?? {});
  const fromPoll = new Set(prefilledMemberIds(attendance.pollPrefill));
  const riders: EventEndRider[] = ticked.map((m) => ({
    memberId: m.memberId,
    name: m.name,
    group: m.group,
    fromPoll: fromPoll.has(m.memberId),
  }));

  // Poll respondents who are still on the roster but not ticked: the likely misses.
  const rosterIds = new Set(members.map((m) => m.id));
  const tickedIds = new Set(ticked.map((m) => m.memberId));
  const missing: EventEndMissing[] = respondents
    .filter((r) => rosterIds.has(r.memberId) && !tickedIds.has(r.memberId))
    .map((r) => ({ name: r.name, group: r.group ?? '' }));

  // A day with no tick and no poll answer is not a ride anyone has to check.
  if (riders.length === 0 && missing.length === 0) return { status: 'nothing-to-check' };

  if (!mailConfigured()) return { status: 'not-configured' };
  const to = eventEndRecipients(members);
  if (to.length === 0) return { status: 'no-recipient' };

  // Claim the send; a second trigger finds the marker and stops. `force` takes the claim over.
  const now = new Date().toISOString();
  const claim: EndMailRecord = { at: now, by, recipients: to.length };
  const claimed = await attendanceRef.child('endMail').transaction((current: EndMailRecord | null) => {
    if (current && !force) return undefined;
    return claim;
  });
  if (!claimed.committed) {
    const existing = (claimed.snapshot.val() ?? null) as EndMailRecord | null;
    return { status: 'already-sent', at: existing?.at ?? now };
  }

  const message = buildEventEndMessage({
    eventId,
    isoDate: event.isoDate,
    location: event.location ?? '',
    departure: event.departure,
    riders,
    missing,
  });
  const result = await sendMail({ to, ...message, kind: 'ride-end', ref: eventId });

  if (!result.sent) {
    // Give the claim back so the next trigger (or a click) can try again; a failed resend keeps the earlier send on record.
    await attendanceRef
      .child('endMail')
      .set(attendance.endMail ?? null)
      .catch(() => {});
    if (result.reason === 'not-configured') return { status: 'not-configured' };
    if (result.reason === 'no-recipient') return { status: 'no-recipient' };
    console.error(`[event-end-mail] send failed for ${eventId}:`, result.error);
    return { status: 'failed', error: result.error ?? 'Envoi impossible' };
  }

  return { status: 'sent', recipients: result.recipients, riders: riders.length, missing: missing.length };
}
