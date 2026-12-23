/**
 * Whose Carré Vert a check-in is: `attendance/<eventId>/members` read by `/leaderboard` entry.
 *
 * The website's check-ins are the only source of the Carré Vert, and they carry two id kinds.
 * Pointage Express, the NFC badge and the weekend poll pre-check write `/members` ids; the admin
 * Carré Vert page writes `/leaderboard` ids (as did the club's spreadsheet sync, removed in
 * December 2026, for the rides before that). The ranking lists `/leaderboard` entries, so each
 * check-in is matched to the entry of the same rider (same accent- and case-folded name as
 * `buildLeaderboardGroupMap`, only when exactly one entry matches), and a club member who has no
 * entry yet gets a row of their own. Without this a Pointage Express tick would never count.
 *
 * Pure: types only, tested without a database.
 */
import { cleanGroupCode, normalizeMemberLookupName } from './pointage-groups';
import { brusselsTodayIso } from './poll-selection';
import type { AttendanceMember, EventAttendance } from './firebase/attendance';
import type { LeaderboardEntry } from './firebase/leaderboard';
import type { Member } from '../types';

/** One rider of the ride on the admin Carré Vert page. */
export interface CarreVertAttendee {
  name: string;
  group: string;
  /** Earliest check-in of the rider on this ride. */
  markedAt: string;
  /** The keys under `attendance/<eventId>/members` that hold this rider (two when he was ticked under both id kinds). */
  storedIds: string[];
}

export type RosterMember = Pick<Member, 'id' | 'name' | 'firstName' | 'lastName' | 'preferredGroup'>;

/** Normalized name → leaderboard entry ids carrying it. */
function leaderboardNameIndex(leaderboard: readonly Pick<LeaderboardEntry, 'id' | 'name'>[]): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const entry of leaderboard) {
    const key = normalizeMemberLookupName(entry.name);
    if (!key || !entry.id) continue;
    index.set(key, [...(index.get(key) ?? []), entry.id]);
  }
  return index;
}

/** Names a check-in can go by: the roster member's display name, "first last", "last first", then the stored name. */
function candidateNames(storedName: string, member: RosterMember | undefined): string[] {
  const names = [member?.name];
  if (member?.firstName && member.lastName) {
    names.push(`${member.firstName} ${member.lastName}`, `${member.lastName} ${member.firstName}`);
  }
  names.push(storedName);
  return names.map(normalizeMemberLookupName).filter(Boolean);
}

/** Finds the leaderboard entry of a check-in from the key and the name it is stored under. */
export type EntryMatcher = (storedId: string, storedName: string) => string | null;

/**
 * The leaderboard entry a stored check-in belongs to: its own key when it is a leaderboard id,
 * else the one entry whose name matches. Null when no entry or several entries match.
 */
export function leaderboardEntryMatcher(
  leaderboard: readonly Pick<LeaderboardEntry, 'id' | 'name'>[],
  roster: readonly RosterMember[]
): EntryMatcher {
  const leaderboardIds = new Set(leaderboard.map((e) => e.id));
  const nameIndex = leaderboardNameIndex(leaderboard);
  const rosterById = new Map(roster.map((m) => [m.id, m]));
  return (storedId, storedName) => {
    if (leaderboardIds.has(storedId)) return storedId;
    for (const name of candidateNames(storedName, rosterById.get(storedId))) {
      const ids = nameIndex.get(name);
      if (ids?.length === 1) return ids[0];
      if (ids && ids.length > 1) return null; // ambiguous: never tick the wrong rider
    }
    return null;
  };
}

/**
 * Re-keys a ride's check-ins to leaderboard entry ids. A check-in that matches no entry (or
 * several) stays under its stored key, so the page can still list it and the count stays right.
 * When a rider is stored under both id kinds, the copy under the entry id gives the name and group.
 */
export function attendanceByLeaderboardEntry(
  members: Readonly<Record<string, AttendanceMember>> | undefined,
  leaderboard: readonly Pick<LeaderboardEntry, 'id' | 'name'>[],
  roster: readonly RosterMember[]
): Record<string, CarreVertAttendee> {
  return attendeesByEntry(members, leaderboardEntryMatcher(leaderboard, roster));
}

function attendeesByEntry(
  members: Readonly<Record<string, AttendanceMember>> | undefined,
  entryOf: EntryMatcher
): Record<string, CarreVertAttendee> {
  const result: Record<string, CarreVertAttendee> = {};

  for (const [storedId, row] of Object.entries(members ?? {})) {
    if (!row) continue;
    const name = row.name ?? '';
    const key = entryOf(storedId, name) ?? storedId;
    const existing = result[key];
    if (!existing) {
      result[key] = { name, group: row.group ?? '', markedAt: row.markedAt ?? '', storedIds: [storedId] };
      continue;
    }
    const entryCopy = storedId === key;
    result[key] = {
      name: entryCopy ? name || existing.name : existing.name || name,
      group: entryCopy ? row.group || existing.group : existing.group || row.group || '',
      markedAt: [existing.markedAt, row.markedAt ?? ''].filter(Boolean).sort()[0] ?? '',
      storedIds: [...existing.storedIds, storedId],
    };
  }
  return result;
}

/**
 * The people the Carré Vert is about: every leaderboard entry, then the club members who have none
 * (a member who joined since), under their `/members` id with no ride yet.
 */
export function carreVertPeople(
  leaderboard: readonly LeaderboardEntry[],
  roster: readonly RosterMember[]
): LeaderboardEntry[] {
  const entryOf = leaderboardEntryMatcher(leaderboard, roster);
  const newcomers = roster
    .filter((m) => m.id && entryOf(m.id, m.name) === null)
    .map((m) => ({ id: m.id, name: m.name, group: cleanGroupCode(m.preferredGroup), rides: 0, dates: [] }));
  return [...leaderboard, ...newcomers];
}

/** True for a stored ranking day (DD/MM/YYYY or YYYY-MM-DD) after `todayIso`. A day without a year is kept. */
function isUpcoming(date: string, todayIso: string): boolean {
  const [, day, month, year] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date) ?? [];
  const iso = year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : date;
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > todayIso;
}

/**
 * What the ranking, the home band, the statistics and the year page compute from: the attendance
 * keyed by the entry of each rider (one key per rider, whichever screen ticked them), and the
 * entries completed with the club members who rode but have no entry. A check-in that belongs to
 * nobody on the roster (a deleted member) gets no row.
 *
 * A ride counts from its own day on: Pointage Express ticks the poll's respondents as soon as an
 * upcoming ride is opened, days before anyone has ridden it.
 */
export function carreVertStandings(
  leaderboard: readonly LeaderboardEntry[],
  allAttendance: readonly EventAttendance[],
  roster: readonly RosterMember[],
  todayIso: string = brusselsTodayIso()
): { entries: LeaderboardEntry[]; allAttendance: EventAttendance[] } {
  const entryOf = leaderboardEntryMatcher(leaderboard, roster);
  const riderGroups = new Map<string, string>();
  const ridden = allAttendance.filter((record) => !record.isoDate || record.isoDate <= todayIso);
  const attendance = ridden.map((record): EventAttendance => {
    const members: Record<string, AttendanceMember> = {};
    for (const [id, rider] of Object.entries(attendeesByEntry(record.members, entryOf))) {
      members[id] = { memberId: id, name: rider.name, group: rider.group, markedAt: rider.markedAt };
      if (!riderGroups.get(id)) riderGroups.set(id, cleanGroupCode(rider.group));
    }
    return { ...record, members };
  });
  const listed = new Set(leaderboard.map((e) => e.id));
  const entries = carreVertPeople(leaderboard, roster)
    .filter((e) => listed.has(e.id) || riderGroups.has(e.id))
    .map((e) => (listed.has(e.id) || e.group ? e : { ...e, group: riderGroups.get(e.id) ?? '' }))
    .map((e) => ({ ...e, dates: (e.dates ?? []).filter((date) => !isUpcoming(date, todayIso)) }));
  return { entries, allAttendance: attendance };
}
