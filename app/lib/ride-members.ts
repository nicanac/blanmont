/**
 * A ride's check-in list under the ids the rest of the app uses.
 *
 * `attendance/<eventId>/members` holds two kinds of keys: Pointage Express, the NFC badge and the
 * poll pre-check write `/members` ids (`member_…`, the id of the session and of a poll answer),
 * while the admin Carré Vert page writes `/leaderboard` ids (`entry_…`), as did the spreadsheet
 * sync removed in December 2026. Who rode a ride (memberRodeRide, rideRiders) compares ids, so a
 * rider ticked there was never « the member » and got no review request, push or
 * « Coureur du jour » ballot. Re-keying those entries to the `/members` id of the same name (the
 * match Pointage Express already makes, app/lib/pointage-groups) fixes every reader at once.
 */
import { normalizeMemberLookupName } from './pointage-groups';
import type { Member } from '../types';

export type MemberIdentity = Pick<Member, 'id' | 'name' | 'firstName' | 'lastName'>;

/** Normalised name → `/members` id; a name two members share maps to null (never guessed). */
function memberIdsByName(members: readonly MemberIdentity[]): Map<string, string | null> {
  const byName = new Map<string, string | null>();
  for (const member of members) {
    if (!member?.id) continue;
    const names = new Set(
      [member.name, [member.firstName, member.lastName].filter(Boolean).join(' ')]
        .map(normalizeMemberLookupName)
        .filter(Boolean)
    );
    for (const name of names) {
      const known = byName.get(name);
      byName.set(name, known === undefined || known === member.id ? member.id : null);
    }
  }
  return byName;
}

/** Display name stored on a check-in entry ('' when it has none). */
function entryName(entry: unknown): string {
  const name = (entry as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : '';
}

/**
 * The attendance record with its check-ins keyed by `/members` id: an entry whose key is not a
 * member id is moved to the member of the same name (accents and case ignored), with `memberId`
 * set to it. An entry with no single matching member, or whose member is already ticked, stays
 * as it is. Everything beside `members` (pollPrefill…) is kept. Pure.
 */
export function withMemberIds<T extends { members?: Record<string, unknown> }>(
  attendance: T,
  members: readonly MemberIdentity[]
): T;
export function withMemberIds<T extends { members?: Record<string, unknown> }>(
  attendance: T | null | undefined,
  members: readonly MemberIdentity[]
): T | null | undefined;
export function withMemberIds<T extends { members?: Record<string, unknown> }>(
  attendance: T | null | undefined,
  members: readonly MemberIdentity[]
): T | null | undefined {
  return rekey(attendance, memberIndex(members));
}

/** `withMemberIds` for a list of rides: the roster is indexed once. */
export function allWithMemberIds<T extends { members?: Record<string, unknown> }>(
  records: readonly T[],
  members: readonly MemberIdentity[]
): T[] {
  const index = memberIndex(members);
  return records.map((record) => rekey(record, index) as T);
}

interface MemberIndex {
  memberIds: ReadonlySet<string>;
  byName: ReadonlyMap<string, string | null>;
}

const memberIndex = (members: readonly MemberIdentity[]): MemberIndex => ({
  memberIds: new Set(members.map((m) => m?.id).filter(Boolean)),
  byName: memberIdsByName(members),
});

function rekey<T extends { members?: Record<string, unknown> }>(
  attendance: T | null | undefined,
  { memberIds, byName }: MemberIndex
): T | null | undefined {
  if (!attendance?.members || memberIds.size === 0) return attendance;

  const entries = Object.entries(attendance.members);
  // Entries already under a member id win over a leaderboard-id entry of the same person.
  const rekeyed: Record<string, unknown> = Object.fromEntries(
    entries.filter(([key]) => memberIds.has(key))
  );
  let changed = false;
  for (const [key, entry] of entries) {
    if (memberIds.has(key)) continue;
    const id = byName.get(normalizeMemberLookupName(entryName(entry)));
    if (!id) {
      if (!(key in rekeyed)) rekeyed[key] = entry;
      continue;
    }
    changed = true;
    if (id in rekeyed) continue;
    rekeyed[id] =
      entry && typeof entry === 'object' ? { ...(entry as object), memberId: id } : entry;
  }
  return changed ? { ...attendance, members: rekeyed } : attendance;
}
