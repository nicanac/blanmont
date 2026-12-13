/**
 * A ride's check-ins as the admin Carré Vert page shows them: keyed by `/leaderboard` entry.
 *
 * `attendance/<eventId>/members` mixes two id kinds. The Carré Vert sheet sync writes
 * `/leaderboard` ids; Pointage Express, the NFC badge and the weekend poll pre-check write
 * `/members` ids. The admin page lists `/leaderboard` entries, so a rider the poll pre-checked
 * (or the captain ticked in Pointage Express) showed unticked there, and « Retirer » could not
 * take him off. This re-keys every check-in to the leaderboard entry of the same rider (same
 * accent- and case-folded name as `buildLeaderboardGroupMap`, only when exactly one entry
 * matches) and remembers the stored keys, so removing the rider deletes every copy.
 *
 * Pure: types only, tested without a database.
 */
import { normalizeMemberLookupName } from './pointage-groups';
import type { AttendanceMember } from './firebase/attendance';
import type { LeaderboardEntry } from './firebase/leaderboard';
import type { Member } from '../types';

/** One rider of the ride on the admin Carré Vert page. */
export interface CarreVertAttendee {
  name: string;
  group: string;
  /** Earliest check-in of the rider on this ride. */
  markedAt: string;
  /** The keys under `attendance/<eventId>/members` that hold this rider (one, two when the sheet and the app both ticked him). */
  storedIds: string[];
}

type RosterMember = Pick<Member, 'id' | 'name' | 'firstName' | 'lastName'>;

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

/**
 * The leaderboard entry a stored check-in belongs to: its own key when it is a leaderboard id,
 * else the one entry whose name matches. Null when no entry or several entries match.
 */
function leaderboardIdOf(
  storedId: string,
  storedName: string,
  leaderboardIds: ReadonlySet<string>,
  nameIndex: ReadonlyMap<string, string[]>,
  rosterById: ReadonlyMap<string, RosterMember>
): string | null {
  if (leaderboardIds.has(storedId)) return storedId;
  for (const name of candidateNames(storedName, rosterById.get(storedId))) {
    const ids = nameIndex.get(name);
    if (ids?.length === 1) return ids[0];
    if (ids && ids.length > 1) return null; // ambiguous: never tick the wrong rider
  }
  return null;
}

/**
 * Re-keys a ride's check-ins to leaderboard entry ids. A check-in that matches no entry (or
 * several) stays under its stored key, so the page can still list it and the count stays right.
 * When the sheet and the app ticked the same rider, the sheet's copy gives the name and group.
 */
export function attendanceByLeaderboardEntry(
  members: Readonly<Record<string, AttendanceMember>> | undefined,
  leaderboard: readonly Pick<LeaderboardEntry, 'id' | 'name'>[],
  roster: readonly RosterMember[]
): Record<string, CarreVertAttendee> {
  const leaderboardIds = new Set(leaderboard.map((e) => e.id));
  const nameIndex = leaderboardNameIndex(leaderboard);
  const rosterById = new Map(roster.map((m) => [m.id, m]));
  const result: Record<string, CarreVertAttendee> = {};

  for (const [storedId, row] of Object.entries(members ?? {})) {
    if (!row) continue;
    const name = row.name ?? '';
    const key = leaderboardIdOf(storedId, name, leaderboardIds, nameIndex, rosterById) ?? storedId;
    const existing = result[key];
    if (!existing) {
      result[key] = { name, group: row.group ?? '', markedAt: row.markedAt ?? '', storedIds: [storedId] };
      continue;
    }
    const sheetCopy = storedId === key;
    result[key] = {
      name: sheetCopy ? name || existing.name : existing.name || name,
      group: sheetCopy ? row.group || existing.group : existing.group || row.group || '',
      markedAt: [existing.markedAt, row.markedAt ?? ''].filter(Boolean).sort()[0] ?? '',
      storedIds: [...existing.storedIds, storedId],
    };
  }
  return result;
}
