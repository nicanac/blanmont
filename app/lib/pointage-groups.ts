import type { LeaderboardEntry } from './firebase/leaderboard';
import type { Member } from '@/app/types';

/**
 * Accent- and case-folded member name for matching `/members` against `/leaderboard`
 * and for accent-insensitive search in Pointage Express.
 */
export function normalizeMemberLookupName(name: string | null | undefined): string {
  return (name ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Cleans a stored group code, dropping blanks and the `'ALL'` sync placeholder
 * (`app/lib/firebase/group-settings.ts`).
 */
export function cleanGroupCode(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return '';
  return trimmed;
}

/**
 * Maps each member ID to its group code found in `/leaderboard` (Carré Vert sheet).
 * Matches by exact ID first, then by accent-folded name (`name`, `firstName lastName`,
 * `lastName firstName`). When duplicate normalized names exist in the leaderboard,
 * the entry with the higher ride count wins.
 */
export function buildLeaderboardGroupMap(
  members: readonly Pick<Member, 'id' | 'name' | 'firstName' | 'lastName'>[],
  leaderboard: readonly (Pick<LeaderboardEntry, 'id' | 'name' | 'group'> & { rides?: number })[]
): Record<string, string> {
  const byId = new Map<string, string>();
  const byName = new Map<string, { group: string; rides: number }>();

  for (const entry of leaderboard) {
    const group = cleanGroupCode(entry.group);
    if (!group) continue;

    if (entry.id) {
      byId.set(entry.id, group);
    }

    const key = normalizeMemberLookupName(entry.name);
    if (!key) continue;

    const rides = typeof entry.rides === 'number' ? entry.rides : 0;
    const existing = byName.get(key);
    if (!existing || rides > existing.rides) {
      byName.set(key, { group, rides });
    }
  }

  const result: Record<string, string> = {};
  for (const member of members) {
    const direct = byId.get(member.id);
    if (direct) {
      result[member.id] = direct;
      continue;
    }

    const byDisplayName = byName.get(normalizeMemberLookupName(member.name))?.group;
    if (byDisplayName) {
      result[member.id] = byDisplayName;
      continue;
    }

    if (member.firstName && member.lastName) {
      const firstLast = byName.get(
        normalizeMemberLookupName(`${member.firstName} ${member.lastName}`)
      )?.group;
      if (firstLast) {
        result[member.id] = firstLast;
        continue;
      }

      const lastFirst = byName.get(
        normalizeMemberLookupName(`${member.lastName} ${member.firstName}`)
      )?.group;
      if (lastFirst) {
        result[member.id] = lastFirst;
      }
    }
  }

  return result;
}

/**
 * Resolves a member's effective cycling group code in Pointage Express without
 * silently defaulting unset members to `'B'`:
 * `attendanceGroup` -> `pollGroup` -> `preferredGroup` -> `leaderboardGroup` -> `''`.
 */
export function resolveMemberGroupCode(sources: {
  attendanceGroup?: string | null;
  pollGroup?: string | null;
  preferredGroup?: string | null;
  leaderboardGroup?: string | null;
}): string {
  return (
    cleanGroupCode(sources.attendanceGroup) ||
    cleanGroupCode(sources.pollGroup) ||
    cleanGroupCode(sources.preferredGroup) ||
    cleanGroupCode(sources.leaderboardGroup) ||
    ''
  );
}
