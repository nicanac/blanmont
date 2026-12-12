import { isMockMode, getFirebaseDatabase, ref, get, set, remove } from './client';
import { getAdminDatabase } from './admin';
import type { PollPrefillRecord } from '../poll-attendance';
import type { EndMailRecord } from '../event-end-mail';

/**
 * Represents attendance for a single calendar event.
 * Stored at: attendance/{eventId}
 */
export interface EventAttendance {
  /** The calendar event ID */
  eventId: string;
  /** ISO date of the event (denormalized for querying) */
  isoDate: string;
  /** Map of memberId -> attendance info */
  members: Record<string, AttendanceMember>;
  /** Last updated timestamp */
  updatedAt?: string;
  /** Members the weekend poll pre-checked (app/lib/poll-attendance). */
  pollPrefill?: PollPrefillRecord;
  /** Set once the end-of-event email went to the admins and road captains (app/lib/event-end-mail-server). */
  endMail?: EndMailRecord;
}

export interface AttendanceMember {
  /** Member ID (from leaderboard) */
  memberId: string;
  /** Member display name (denormalized) */
  name: string;
  /** Group (denormalized) */
  group: string;
  /** When this attendance was recorded */
  markedAt: string;
}

/**
 * Fetches attendance for a specific event.
 */
export const getEventAttendance = async (eventId: string): Promise<EventAttendance | null> => {
  if (isMockMode) {
    return null;
  }

  try {
    let snapshot;

    if (typeof window === 'undefined') {
      const db = getAdminDatabase();
      snapshot = await db.ref(`attendance/${eventId}`).once('value');
    } else {
      const db = getFirebaseDatabase();
      const attendanceRef = ref(db, `attendance/${eventId}`);
      snapshot = await get(attendanceRef);
    }

    if (!snapshot.exists()) return null;

    const data = snapshot.val();
    // Same shape as getAllAttendance: the pre-check marker decides who rode (memberRodeRide).
    return {
      eventId,
      isoDate: data.isoDate || '',
      members: data.members || {},
      updatedAt: data.updatedAt,
      ...(data.pollPrefill ? { pollPrefill: data.pollPrefill as PollPrefillRecord } : {}),
      ...(data.endMail ? { endMail: data.endMail as EndMailRecord } : {}),
    };
  } catch (error) {
    console.error('Failed to fetch event attendance:', error);
    return null;
  }
};

/**
 * Fetches attendance for all events.
 */
export const getAllAttendance = async (): Promise<EventAttendance[]> => {
  if (isMockMode) {
    return [];
  }

  try {
    let snapshot;

    if (typeof window === 'undefined') {
      const db = getAdminDatabase();
      snapshot = await db.ref('attendance').once('value');
    } else {
      const db = getFirebaseDatabase();
      const attendanceRef = ref(db, 'attendance');
      snapshot = await get(attendanceRef);
    }

    if (!snapshot.exists()) return [];

    const val = snapshot.val() as Record<string, Record<string, unknown>>;
    return Object.entries(val).map(([eventId, data]) => ({
      eventId,
      isoDate: (data.isoDate as string) || '',
      members: (data.members as Record<string, AttendanceMember>) || {},
      updatedAt: data.updatedAt as string | undefined,
      ...(data.pollPrefill ? { pollPrefill: data.pollPrefill as PollPrefillRecord } : {}),
      ...(data.endMail ? { endMail: data.endMail as EndMailRecord } : {}),
    }));
  } catch (error) {
    console.error('Failed to fetch all attendance:', error);
    return [];
  }
};

/**
 * Sets the full attendance for an event (used by admin and the Google Sheet sync).
 *
 * Replaces `isoDate`, `members` and `updatedAt` only: the markers beside them (`pollPrefill`,
 * `endMail`) stay. Setting the whole node dropped them, so the poll pre-check came back as "never
 * done" and the end-of-ride email as "never sent".
 */
export const setEventAttendance = async (
  eventId: string,
  isoDate: string,
  members: Record<string, AttendanceMember>
): Promise<{ success: boolean; error?: string }> => {
  if (isMockMode) {
    return { success: true };
  }

  try {
    const dataToSave = {
      isoDate,
      members,
      updatedAt: new Date().toISOString(),
    };

    if (typeof window === 'undefined') {
      const db = getAdminDatabase();
      await db.ref(`attendance/${eventId}`).update(dataToSave);
    } else {
      const db = getFirebaseDatabase();
      await Promise.all(
        Object.entries(dataToSave).map(([key, value]) => set(ref(db, `attendance/${eventId}/${key}`), value))
      );
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to set event attendance:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Adds a single member to an event's attendance.
 */
export const addMemberAttendance = async (
  eventId: string,
  isoDate: string,
  member: AttendanceMember
): Promise<{ success: boolean; error?: string }> => {
  if (isMockMode) {
    return { success: true };
  }

  try {
    if (typeof window === 'undefined') {
      const db = getAdminDatabase();
      await db.ref(`attendance/${eventId}/isoDate`).set(isoDate);
      await db.ref(`attendance/${eventId}/members/${member.memberId}`).set({
        ...member,
        markedAt: new Date().toISOString(),
      });
      await db.ref(`attendance/${eventId}/updatedAt`).set(new Date().toISOString());
    } else {
      const db = getFirebaseDatabase();
      // Ensure the isoDate is set on the attendance record
      const dateRef = ref(db, `attendance/${eventId}/isoDate`);
      await set(dateRef, isoDate);

      const memberRef = ref(db, `attendance/${eventId}/members/${member.memberId}`);
      await set(memberRef, {
        ...member,
        markedAt: new Date().toISOString(),
      });

      const updatedAtRef = ref(db, `attendance/${eventId}/updatedAt`);
      await set(updatedAtRef, new Date().toISOString());
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to add member attendance:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Removes a single member from an event's attendance.
 */
export const removeMemberAttendance = async (
  eventId: string,
  memberId: string
): Promise<{ success: boolean; error?: string }> => {
  if (isMockMode) {
    return { success: true };
  }

  try {
    if (typeof window === 'undefined') {
      const db = getAdminDatabase();
      await db.ref(`attendance/${eventId}/members/${memberId}`).remove();
      await db.ref(`attendance/${eventId}/updatedAt`).set(new Date().toISOString());
    } else {
      const db = getFirebaseDatabase();
      const memberRef = ref(db, `attendance/${eventId}/members/${memberId}`);
      await remove(memberRef);

      const updatedAtRef = ref(db, `attendance/${eventId}/updatedAt`);
      await set(updatedAtRef, new Date().toISOString());
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to remove member attendance:', error);
    return { success: false, error: String(error) };
  }
};
