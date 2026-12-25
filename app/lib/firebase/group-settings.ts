import { clubCache } from '../practice-club/cached';
import {
  DEFAULT_GROUP_SETTINGS,
  GROUP_SETTINGS_CACHE_TAG,
  GROUP_SETTINGS_PATH,
  type GroupSettings,
} from '@/app/constants/groups';
import { normalizeGroupSettings, groupKey } from '../groupLabels';
import { isMockMode } from './client';
import { leaderboardEntryMatcher, type RosterMember } from '../carre-vert-attendance';

/**
 * Reads the group naming settings with the Admin SDK (server only).
 * Falls back to defaults in mock mode or when the read fails, so pages always render.
 */
export async function getGroupSettings(): Promise<GroupSettings> {
  if (isMockMode) return DEFAULT_GROUP_SETTINGS;
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(GROUP_SETTINGS_PATH).once('value');
    return normalizeGroupSettings(snapshot.exists() ? snapshot.val() : null);
  } catch (error) {
    console.error('Error fetching group settings from Firebase:', error);
    return DEFAULT_GROUP_SETTINGS;
  }
}

/**
 * Cached read used by the root layout. Invalidated by tag when an admin saves.
 */
export const getCachedGroupSettings = clubCache(getGroupSettings, [GROUP_SETTINGS_PATH], {
  tags: [GROUP_SETTINGS_CACHE_TAG],
  revalidate: 3600,
});

/**
 * Persists validated group settings (Admin SDK).
 */
export async function updateGroupSettings(settings: GroupSettings): Promise<GroupSettings> {
  const normalized = normalizeGroupSettings({
    groups: settings.groups,
    updatedAt: new Date().toISOString(),
  });
  if (isMockMode) return normalized;

  const { getAdminDatabase } = await import('./admin');
  await getAdminDatabase().ref(GROUP_SETTINGS_PATH).set(normalized);
  return normalized;
}

/**
 * People per stored group code. A member and their Carré Vert entry are one person: they count once per
 * code, and only a code the two records disagree on keeps its own count (it is still in use).
 */
export function countGroupUsage(
  leaderboard: ReadonlyArray<{ id: string; name: string; group?: unknown }>,
  members: ReadonlyArray<RosterMember>
): Record<string, { code: string; count: number }> {
  const people = new Map<string, { code: string; ids: Set<string> }>();
  const add = (raw: unknown, person: string): void => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const key = groupKey(raw);
    if (key === 'ALL') return; // sync placeholder, not a real group
    const seen = people.get(key) ?? { code: raw.trim(), ids: new Set<string>() };
    seen.ids.add(person);
    people.set(key, seen);
  };
  const entryOf = leaderboardEntryMatcher(leaderboard, members);
  for (const entry of leaderboard) add(entry.group, entry.id);
  for (const m of members) add(m.preferredGroup, entryOf(m.id, m.name ?? '') ?? `member:${m.id}`);
  return Object.fromEntries([...people].map(([key, { code, ids }]) => [key, { code, count: ids.size }]));
}

/**
 * Counts how many people use each stored group code, so the
 * admin screen can list every code actually present in the data (including ones that
 * are not configured yet). Keys are normalized codes (see `groupKey`).
 */
export async function getGroupUsage(): Promise<Record<string, { code: string; count: number }>> {
  if (isMockMode) return {};
  try {
    const { getAdminDatabase } = await import('./admin');
    const db = getAdminDatabase();
    const [leaderboard, members] = await Promise.all([
      db.ref('leaderboard').once('value'),
      db.ref('members').once('value'),
    ]);
    // The key is the id (a record may hold none); a record without a name matches nobody.
    const rows = <T>(snapshot: { val: () => unknown }): T[] =>
      Object.entries((snapshot.val() ?? {}) as Record<string, object | null>).flatMap(([id, row]) =>
        row ? [{ name: '', ...row, id } as T] : []
      );
    return countGroupUsage(rows(leaderboard), rows(members));
  } catch (error) {
    console.error('Error computing group usage:', error);
    return {};
  }
}
