/**
 * What the Google Sheet sync must not erase (cron `sync-leaderboard`, `import-csv`).
 *
 * The sync rebuilds a year's attendance from the sheet: it clears every ride of the year, then
 * writes the sheet's riders. The riders the weekend poll pre-checked on the ride's day
 * (app/lib/poll-attendance) are in the app only, so without this they vanish at the next sync and
 * the ride shows 0 present. They stay for good, until an admin unticks them.
 *
 * Pure: no Firebase import (types only), so it is tested without a database.
 */
import { pollKeptMembers } from './poll-attendance';
import type { AttendanceMember, EventAttendance } from './firebase/attendance';
import type { CalendarEvent } from '../types';

export interface KeptPollAttendance {
  /** Event id → the pre-checked riders still ticked on that ride. Rides with none are left out. */
  membersByEvent: Record<string, Record<string, AttendanceMember>>;
  /** Member id → the `DD/MM/YYYY` days of those rides, for the member's leaderboard `dates`. */
  datesByMember: Map<string, string[]>;
}

/** `2026-12-05` → `05/12/2026`, the format of `leaderboard/<id>/dates`; null for anything else. */
export function leaderboardDateOf(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

/**
 * Pre-checked riders to keep for the rides of `year`.
 * `events` are the calendar's rides (an attendance record without a ride is not touched by the
 * sync, so it is not listed), `allAttendance` what `getAllAttendance` read before the clear.
 */
export function keptPollAttendance(
  events: readonly Pick<CalendarEvent, 'id' | 'isoDate'>[],
  allAttendance: readonly Pick<EventAttendance, 'eventId' | 'members' | 'pollPrefill'>[],
  year: number
): KeptPollAttendance {
  const attendanceByEvent = new Map(allAttendance.map((a) => [a.eventId, a]));
  const membersByEvent: KeptPollAttendance['membersByEvent'] = {};
  const datesByMember = new Map<string, string[]>();

  for (const event of events) {
    if (!event.isoDate?.startsWith(`${year}-`)) continue;
    const kept = pollKeptMembers<AttendanceMember>(attendanceByEvent.get(event.id));
    const memberIds = Object.keys(kept);
    if (memberIds.length === 0) continue;

    membersByEvent[event.id] = kept;
    const date = leaderboardDateOf(event.isoDate);
    if (!date) continue;
    for (const memberId of memberIds) {
      const dates = datesByMember.get(memberId) ?? [];
      if (!dates.includes(date)) dates.push(date);
      datesByMember.set(memberId, dates);
    }
  }

  return { membersByEvent, datesByMember };
}

/** True when two date lists hold the same days, whatever their order. */
export function sameDates(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
}
