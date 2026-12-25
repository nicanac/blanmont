/** The practice clubs that are open, in the memory of the server: nothing of them ever reaches the real database. */
import { createMemoryRtdb, type MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';
import { PRACTICE_MAX_AGE_SECONDS } from './token';

/** One club weighs about half a megabyte; the officers of one club never need more at once. */
const MAX_CLUBS = 30;

interface OpenClub {
  memberId: string;
  database: MemoryRtdb;
  openedAt: number;
}

const KEY = Symbol.for('blanmont.practice-club.store');
/** Shared by every bundle of this server process. */
function clubs(): Map<string, OpenClub> {
  const shared = globalThis as typeof globalThis & { [KEY]?: Map<string, OpenClub> };
  return (shared[KEY] ??= new Map());
}

export function openClub(run: string, memberId: string, tree: Record<string, unknown>, now = Date.now()): MemoryRtdb {
  const all = clubs();
  for (const [id, club] of all) {
    if (club.memberId === memberId || now - club.openedAt > PRACTICE_MAX_AGE_SECONDS * 1000) all.delete(id);
  }
  while (all.size >= MAX_CLUBS) all.delete(all.keys().next().value as string);
  const database = createMemoryRtdb(tree);
  all.set(run, { memberId, database, openedAt: now });
  return database;
}

/** Null when the server restarted since, or when the club was closed. */
export const clubOf = (run: string): MemoryRtdb | null => clubs().get(run)?.database ?? null;

export const closeClub = (run: string): boolean => clubs().delete(run);
