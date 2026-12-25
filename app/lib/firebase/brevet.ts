/**
 * Progress of « Le Brevet » (app/lib/brevet/progress): `brevet/<memberId>`, one record per member. Server only
 * (Admin SDK); the database rules deny every client read and write.
 */
import { EMPTY_PROGRESS, mergeProgress, parseProgress, type BrevetProgress } from '../brevet/progress';
import { isMockMode } from './client';

export const BREVET_NODE = 'brevet';

/** In-memory store for local development without Firebase credentials. */
const mockStore: Record<string, BrevetProgress> = {};

export async function getBrevetProgress(memberId: string): Promise<BrevetProgress> {
  if (isMockMode) return mockStore[memberId] ?? EMPTY_PROGRESS;
  const { getAdminDatabase } = await import('./admin');
  const snapshot = await getAdminDatabase().ref(`${BREVET_NODE}/${memberId}`).once('value');
  return parseProgress(snapshot.val());
}

/** Adds what a browser knows to what the club knows: two devices of the same member never erase each other. */
export async function saveBrevetProgress(memberId: string, incoming: BrevetProgress, now: Date = new Date()): Promise<BrevetProgress> {
  if (isMockMode) return (mockStore[memberId] = mergeProgress(mockStore[memberId] ?? EMPTY_PROGRESS, incoming));
  const { getAdminDatabase } = await import('./admin');
  let merged = incoming;
  await getAdminDatabase()
    .ref(`${BREVET_NODE}/${memberId}`)
    .transaction((current: unknown) => {
      merged = mergeProgress(parseProgress(current), incoming);
      return { ...merged, updatedAt: now.toISOString() };
    });
  return merged;
}

export async function deleteBrevetProgress(memberId: string): Promise<void> {
  if (isMockMode) {
    delete mockStore[memberId];
    return;
  }
  const { getAdminDatabase } = await import('./admin');
  await getAdminDatabase().ref(`${BREVET_NODE}/${memberId}`).remove();
}

/** Every member's progress, for the administrators' table of the hub ({} when the read fails). */
export async function listBrevetProgress(): Promise<Record<string, BrevetProgress>> {
  if (isMockMode) return { ...mockStore };
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(BREVET_NODE).once('value');
    const raw = (snapshot.val() ?? {}) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).map(([id, value]) => [id, parseProgress(value)]));
  } catch (error) {
    console.error('Failed to read the progress of the Brevet:', error);
    return {};
  }
}
