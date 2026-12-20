import { NextRequest, NextResponse } from 'next/server';
import type { Database } from 'firebase-admin/database';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { getMembers } from '@/app/lib/firebase/members';
import { calculateMemberCarres, parseDateInfo } from '@/app/lib/carreVert';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { recordActivity } from '@/app/lib/logging/activityLogger';
import { pollRespondentsForRide } from '@/app/lib/poll-attendance-loader';
import { sendEventEndMail, type EventEndMailOutcome } from '@/app/lib/event-end-mail-server';
import {
  pollPrefillCandidates,
  prefilledMemberIds,
  type PollPrefillRecord,
} from '@/app/lib/poll-attendance';
import { RecordIdSchema } from '@/app/lib/validation';
import { buildLeaderboardGroupMap, resolveMemberGroupCode } from '@/app/lib/pointage-groups';
import { verifyMemberTag } from '@/app/lib/pointage-tag-server';
import { getTagEpoch } from '@/app/lib/badge';
import type { AttendanceMember } from '@/app/lib/firebase/attendance';
import type { SessionUser } from '@/app/lib/auth/session';

/**
 * GET /api/admin/attendance?eventId=xxx
 * Fetch attendance for a specific event, or all attendance if no eventId.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'pointage-express');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('eventId');
    if (eventId && !RecordIdSchema.safeParse(eventId).success) {
      return NextResponse.json({ error: 'Identifiant de sortie invalide' }, { status: 400 });
    }
    const db = getAdminDatabase();

    if (eventId) {
      const snapshot = await db.ref(`attendance/${eventId}`).once('value');
      if (!snapshot.exists()) {
        return NextResponse.json({ members: {} });
      }
      return NextResponse.json({ eventId, ...snapshot.val() });
    }

    // Return all attendance
    const snapshot = await db.ref('attendance').once('value');
    if (!snapshot.exists()) {
      return NextResponse.json({});
    }
    return NextResponse.json(snapshot.val());
  } catch (error) {
    console.error('Error fetching attendance:', error);
    return NextResponse.json({ error: 'Failed to fetch attendance' }, { status: 500 });
  }
}

/** Adds the ride's day to a member's leaderboard entry (Carré Vert), when they have one. */
async function addLeaderboardDate(db: Database, memberId: string, isoDate: string): Promise<void> {
  try {
    const memberSnap = await db.ref(`leaderboard/${memberId}`).once('value');
    if (!memberSnap.exists()) return;
    const memberData = memberSnap.val() || {};
    const currentDates: string[] = Array.isArray(memberData.dates) ? memberData.dates : [];
    const dateInfo = parseDateInfo(isoDate);
    if (!dateInfo) return;

    const dateStrWithYear = `${String(dateInfo.day).padStart(2, '0')}/${String(dateInfo.month).padStart(2, '0')}/${dateInfo.year}`;
    const alreadyHasDate = currentDates.some((d) => {
      const info = parseDateInfo(d);
      return info && info.isoDate === dateInfo.isoDate;
    });
    if (alreadyHasDate) return;

    const updatedDates = [...currentDates, dateStrWithYear];
    await db.ref(`leaderboard/${memberId}`).update({
      dates: updatedDates,
      rides: calculateMemberCarres(updatedDates).carres,
      updatedAt: new Date().toISOString(),
    });
  } catch (leaderboardError) {
    console.warn('Could not update leaderboard for member:', memberId, leaderboardError);
  }
}

/** Removes the ride's day from a member's leaderboard entry, when they have one. */
async function removeLeaderboardDate(db: Database, memberId: string, isoDate: string): Promise<void> {
  try {
    const memberSnap = await db.ref(`leaderboard/${memberId}`).once('value');
    if (!memberSnap.exists()) return;
    const memberData = memberSnap.val() || {};
    const currentDates: string[] = Array.isArray(memberData.dates) ? memberData.dates : [];
    const dateInfo = parseDateInfo(isoDate);
    if (!dateInfo) return;

    const updatedDates = currentDates.filter((d) => {
      const info = parseDateInfo(d);
      return !info || info.isoDate !== dateInfo.isoDate;
    });
    await db.ref(`leaderboard/${memberId}`).update({
      dates: updatedDates,
      rides: calculateMemberCarres(updatedDates).carres,
      updatedAt: new Date().toISOString(),
    });
  } catch (leaderboardError) {
    console.warn('Could not update leaderboard for member:', memberId, leaderboardError);
  }
}

const activityUser = (
  user: SessionUser
): {
  isAuthenticated: true;
  userId: SessionUser['id'];
  userName: SessionUser['name'];
  userEmail: SessionUser['email'];
  role: SessionUser['role'];
} => ({
  isAuthenticated: true,
  userId: user.id,
  userName: user.name,
  userEmail: user.email,
  role: user.role,
});

/**
 * Ticks the members who answered the weekend poll that they ride on the event's day
 * (app/lib/poll-attendance). Only members not present yet and never ticked by the poll before:
 * a member the captain unticked stays unticked. `onlyIfFirst` (the automatic pre-check on the
 * ride's day) does nothing once the poll has pre-checked this ride, even from another phone.
 * Answers the members ticked, every member the poll ticked so far, and the ride's attendance.
 */
async function prefillFromPoll(
  db: Database,
  user: SessionUser,
  eventId: string,
  onlyIfFirst: boolean
): Promise<NextResponse> {
  const eventSnap = await db.ref(`calendar-events/${eventId}`).once('value');
  const isoDate: unknown = eventSnap.exists() ? eventSnap.val()?.isoDate : undefined;
  if (typeof isoDate !== 'string' || !isoDate) {
    return NextResponse.json({ error: 'Sortie introuvable' }, { status: 404 });
  }

  const attendanceRef = db.ref(`attendance/${eventId}`);
  const [respondents, members, attendanceSnap, leaderboardSnap] = await Promise.all([
    pollRespondentsForRide(isoDate),
    getMembers(),
    attendanceRef.once('value'),
    db.ref('leaderboard').once('value').catch(() => null),
  ]);
  const rawLeaderboard = leaderboardSnap?.exists()
    ? (leaderboardSnap.val() as Record<string, { name?: string; group?: string; rides?: number }>)
    : {};
  const leaderboardEntries = Object.entries(rawLeaderboard).map(([id, entry]) => ({
    id,
    name: entry?.name ?? '',
    group: entry?.group ?? '',
    rides: entry?.rides,
  }));
  const leaderboardGroups = buildLeaderboardGroupMap(members, leaderboardEntries);
  const attendance = (attendanceSnap.val() ?? {}) as {
    members?: Record<string, AttendanceMember>;
    pollPrefill?: PollPrefillRecord;
  };
  const present = Object.keys(attendance.members ?? {});
  const membersById = new Map(members.map((m) => [m.id, m]));
  // Only club members the roster shows (a deleted member's old answer is skipped).
  const candidates = pollPrefillCandidates(
    respondents.filter((r) => membersById.has(r.memberId)),
    present,
    prefilledMemberIds(attendance.pollPrefill)
  );

  // Claim the members on the marker first: two phones pre-checking at once tick each member once.
  let claimed: string[] = [];
  const now = new Date().toISOString();
  const result = await attendanceRef.child('pollPrefill').transaction((current: PollPrefillRecord | null) => {
    if (onlyIfFirst && current) return undefined; // already pre-checked: abort
    const seen = current?.memberIds ?? {};
    claimed = candidates.filter((id) => !seen[id]);
    if (claimed.length === 0) return undefined; // nothing new: abort, write nothing
    return {
      at: now,
      by: user.name || user.email || 'Admin',
      memberIds: { ...seen, ...Object.fromEntries(claimed.map((id) => [id, true])) },
    };
  });
  const record = (result.snapshot.val() ?? null) as PollPrefillRecord | null;
  if (!result.committed) claimed = [];

  const byId = new Map(respondents.map((r) => [r.memberId, r]));
  const added: AttendanceMember[] = claimed.map((memberId) => {
    const member = membersById.get(memberId);
    const respondent = byId.get(memberId);
    return {
      memberId,
      name: member?.name || respondent?.name || memberId,
      // The group answered for this weekend, else the member's usual group or leaderboard group.
      group: resolveMemberGroupCode({
        pollGroup: respondent?.group,
        preferredGroup: member?.preferredGroup,
        leaderboardGroup: leaderboardGroups[memberId],
      }),
      markedAt: now,
    };
  });

  if (added.length > 0) {
    await attendanceRef.update({
      isoDate,
      updatedAt: now,
      ...Object.fromEntries(added.map((m) => [`members/${m.memberId}`, m])),
    });
    await Promise.all(added.map((m) => addLeaderboardDate(db, m.memberId, isoDate)));
    await recordActivity({
      category: 'admin',
      action: 'admin:attendance_prefilled',
      title: `Pointage pré-coché depuis le sondage : ${added.length} membre${added.length > 1 ? 's' : ''}`,
      severity: 'info',
      user: activityUser(user),
      metadata: { eventId, isoDate, memberIds: claimed, auto: onlyIfFirst },
    }).catch(() => {});
  }

  const membersNow = { ...(attendance.members ?? {}), ...Object.fromEntries(added.map((m) => [m.memberId, m])) };
  return NextResponse.json({
    success: true,
    added,
    prefilled: prefilledMemberIds(record),
    members: membersNow,
  });
}

/**
 * Unticks members the poll pre-checked (the "Annuler" of the pre-check toast). They leave the
 * marker too, so the "Cocher les répondants" button offers them again; the marker itself stays,
 * so the automatic pre-check does not come back.
 */
async function undoPollPrefill(
  db: Database,
  user: SessionUser,
  eventId: string,
  memberIds: string[]
): Promise<NextResponse> {
  const attendanceRef = db.ref(`attendance/${eventId}`);
  const snapshot = await attendanceRef.once('value');
  const attendance = (snapshot.val() ?? {}) as { isoDate?: string; pollPrefill?: PollPrefillRecord };
  const prefilled = new Set(prefilledMemberIds(attendance.pollPrefill));
  // Only members the poll ticked: a tick made by hand is never undone here.
  const removed = [...new Set(memberIds)].filter((id) => prefilled.has(id));

  if (removed.length > 0) {
    await attendanceRef.update({
      updatedAt: new Date().toISOString(),
      ...Object.fromEntries(removed.flatMap((id) => [[`members/${id}`, null], [`pollPrefill/memberIds/${id}`, null]])),
    });
    if (attendance.isoDate) {
      await Promise.all(removed.map((id) => removeLeaderboardDate(db, id, attendance.isoDate as string)));
    }
    await recordActivity({
      category: 'admin',
      action: 'admin:attendance_prefill_undone',
      title: `Pré-cochage du sondage annulé : ${removed.length} membre${removed.length > 1 ? 's' : ''}`,
      severity: 'info',
      user: activityUser(user),
      metadata: { eventId, memberIds: removed },
    }).catch(() => {});
  }

  return NextResponse.json({
    success: true,
    removed,
    prefilled: [...prefilled].filter((id) => !removed.includes(id)),
  });
}

/** HTTP status of each way the end-of-event email can end. */
const END_EVENT_STATUS: Record<EventEndMailOutcome['status'], number> = {
  sent: 200,
  'nothing-to-check': 200,
  'already-sent': 409,
  'not-found': 404,
  'no-recipient': 422,
  'not-configured': 503,
  failed: 502,
};

/**
 * "Terminer la sortie": mails the admins and the road captains the Carré Vert of the ride to check
 * (app/lib/event-end-mail). Once per ride unless `force` (the button's "Renvoyer"); the evening cron
 * skips a ride mailed here.
 */
async function endEvent(db: Database, user: SessionUser, eventId: string, force: boolean): Promise<NextResponse> {
  const outcome = await sendEventEndMail(db, eventId, { by: user.name || user.email || 'Admin', force });
  if (outcome.status === 'sent') {
    await recordActivity({
      category: 'admin',
      action: 'admin:event_end_mail_sent',
      title: `E-mail de vérification du Carré Vert envoyé : ${outcome.riders} coureur${outcome.riders > 1 ? 's' : ''} pointé${outcome.riders > 1 ? 's' : ''}`,
      severity: 'info',
      user: activityUser(user),
      metadata: { eventId, recipients: outcome.recipients, riders: outcome.riders, missing: outcome.missing, force },
    }).catch(() => {});
  }
  return NextResponse.json({ success: outcome.status === 'sent', ...outcome }, { status: END_EVENT_STATUS[outcome.status] });
}

/**
 * POST /api/admin/attendance
 * Body: { eventId, isoDate, memberId, name, group, action: 'add' | 'remove', source?: 'tag', tagSig?, storedIds? }
 *       (`storedIds`, with 'remove' = the other keys under `members/` holding the same rider: the admin
 *        Carré Vert page lists `/leaderboard` ids, a poll or Pointage Express tick is kept under a `/members` id)
 *       (`source: 'tag'` = scanned NFC tag or QR code: `tagSig` is checked, 403 / 503 otherwise)
 *     | { eventId, action: 'prefill-poll', onlyIfFirst?: boolean }
 *     | { eventId, action: 'undo-prefill', memberIds: string[] }
 *     | { eventId, action: 'end-event', force?: boolean }  (the "Terminer la sortie" button: mails the admins and road captains the list to check)
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'pointage-express');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const data = await request.json();
    const { eventId, isoDate, memberId, name, group, action } = data;

    if (action === 'prefill-poll' || action === 'undo-prefill' || action === 'end-event') {
      if (!RecordIdSchema.safeParse(eventId).success) {
        return NextResponse.json({ error: 'Identifiant de sortie invalide' }, { status: 400 });
      }
      const db = getAdminDatabase();
      if (action === 'end-event') {
        return await endEvent(db, authCheck.user, eventId, data.force === true);
      }
      if (action === 'prefill-poll') {
        return await prefillFromPoll(db, authCheck.user, eventId, data.onlyIfFirst === true);
      }
      const ids: unknown = data.memberIds;
      if (!Array.isArray(ids) || ids.length > 500 || !ids.every((id) => RecordIdSchema.safeParse(id).success)) {
        return NextResponse.json({ error: 'Liste de membres invalide' }, { status: 400 });
      }
      return await undoPollPrefill(db, authCheck.user, eventId, ids as string[]);
    }

    if (!eventId || !memberId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields: eventId, memberId, action' },
        { status: 400 }
      );
    }

    if (!RecordIdSchema.safeParse(eventId).success || !RecordIdSchema.safeParse(memberId).success) {
      return NextResponse.json(
        { error: 'Identifiant de sortie ou de membre invalide' },
        { status: 400 }
      );
    }

    const db = getAdminDatabase();

    if (action === 'add') {
      if (!isoDate || !name) {
        return NextResponse.json(
          { error: 'Missing required fields for add: isoDate, name' },
          { status: 400 }
        );
      }

      // A tick that comes from a scanned NFC tag or QR code (`source: 'tag'`) must carry the tag's
      // signature. A manual tick keeps today's rule: the captain's session is enough.
      const viaTag = data.source === 'tag';
      if (viaTag) {
        // The member's badge epoch: a revoked badge no longer verifies (app/lib/badge.ts).
        const check = verifyMemberTag(String(memberId), data.tagSig, undefined, await getTagEpoch(String(memberId)));
        if (!check.ok) {
          const notConfigured = check.reason === 'not-configured';
          return NextResponse.json(
            {
              error: notConfigured
                ? 'Pointage par tag désactivé : clé de signature absente côté serveur'
                : 'Tag non reconnu : signature absente ou invalide',
              code: notConfigured ? 'tag-not-configured' : 'tag-invalid',
            },
            { status: notConfigured ? 503 : 403 }
          );
        }
      }

      // Set the isoDate on the attendance record
      await db.ref(`attendance/${eventId}/isoDate`).set(isoDate);

      // Add the member to attendance
      await db.ref(`attendance/${eventId}/members/${memberId}`).set({
        memberId,
        name,
        group: group || '',
        markedAt: new Date().toISOString(),
      });

      await db.ref(`attendance/${eventId}/updatedAt`).set(new Date().toISOString());

      // Also keep leaderboard entry in sync
      await addLeaderboardDate(db, memberId, isoDate);

      await recordActivity({
        category: 'admin',
        action: 'admin:attendance_marked',
        title: `Pointage présence : ${name} (${group ? `Groupe ${group}` : 'Présent'})${viaTag ? ' par tag NFC/QR' : ''}`,
        severity: 'info',
        user: activityUser(authCheck.user),
        metadata: { eventId, memberId, name, group, isoDate, ...(viaTag ? { via: 'tag' } : {}) },
      }).catch(() => {});

      return NextResponse.json({ success: true });
    }

    if (action === 'remove') {
      const extra: unknown = data.storedIds;
      if (
        extra !== undefined &&
        (!Array.isArray(extra) || extra.length > 10 || !extra.every((id) => RecordIdSchema.safeParse(id).success))
      ) {
        return NextResponse.json({ error: 'Liste de membres invalide' }, { status: 400 });
      }
      const storedIds = [...new Set([memberId as string, ...((extra as string[] | undefined) ?? [])])];
      await Promise.all(storedIds.map((id) => db.ref(`attendance/${eventId}/members/${id}`).remove()));
      await db.ref(`attendance/${eventId}/updatedAt`).set(new Date().toISOString());

      // Also keep leaderboard entry in sync. The isoDate comes with the request, else from the record.
      let targetIso = isoDate;
      if (!targetIso) {
        try {
          const eventSnap = await db.ref(`attendance/${eventId}/isoDate`).once('value');
          if (eventSnap.exists()) targetIso = eventSnap.val();
        } catch (lookupError) {
          console.warn('Could not read the attendance date of event:', eventId, lookupError);
        }
      }
      if (targetIso) await removeLeaderboardDate(db, memberId, targetIso);

      await recordActivity({
        category: 'admin',
        action: 'admin:attendance_removed',
        title: `Retrait présence pour membre : ${name || memberId}`,
        severity: 'info',
        user: activityUser(authCheck.user),
        metadata: { eventId, memberId, name, isoDate, ...(storedIds.length > 1 ? { storedIds } : {}) },
      }).catch(() => {});

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action. Use "add" or "remove".' }, { status: 400 });
  } catch (error) {
    console.error('Error updating attendance:', error);
    return NextResponse.json({ error: 'Failed to update attendance' }, { status: 500 });
  }
}
