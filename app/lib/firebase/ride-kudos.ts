/**
 * « Coureur du jour » votes (app/lib/ride-kudos): `ride-kudos/<eventId>/<voterId>`, one vote per
 * member and ride. Server only (Admin SDK); the database rules deny every client read and write.
 */
import { sanitizeKudosReasons, type RideKudosVote } from '../ride-kudos';
import { isMockMode } from './client';

export const RIDE_KUDOS_NODE = 'ride-kudos';

/** In-memory store for local development without Firebase credentials. */
const mockStore: Record<string, Record<string, RideKudosVote>> = {};

/** A stored value as a vote, or null when it is not one. */
function toVote(voterId: string, raw: unknown): RideKudosVote | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Partial<RideKudosVote>;
  if (typeof v.nomineeId !== 'string' || !v.nomineeId) return null;
  const vote: RideKudosVote = {
    voterId: typeof v.voterId === 'string' && v.voterId ? v.voterId : voterId,
    nomineeId: v.nomineeId,
    nomineeName: typeof v.nomineeName === 'string' ? v.nomineeName : '',
    reasons: sanitizeKudosReasons(v.reasons),
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : '',
  };
  if (typeof v.note === 'string' && v.note.trim()) vote.note = v.note.trim();
  if (typeof v.updatedAt === 'string') vote.updatedAt = v.updatedAt;
  return vote;
}

/** Every vote cast for a ride ([] when none, or when the read fails). */
export async function getRideKudos(eventId: string): Promise<RideKudosVote[]> {
  if (!eventId) return [];
  if (isMockMode) return Object.values(mockStore[eventId] ?? {});
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(`${RIDE_KUDOS_NODE}/${eventId}`).once('value');
    const raw = (snapshot.val() ?? {}) as Record<string, unknown>;
    return Object.entries(raw)
      .map(([voterId, value]) => toVote(voterId, value))
      .filter((v): v is RideKudosVote => v !== null);
  } catch (error) {
    console.error(`Failed to read the rider-of-the-day votes of ${eventId}:`, error);
    return [];
  }
}

/**
 * Casts or replaces a member's vote for a ride; keeps the first vote's `createdAt`.
 * The caller checks who may vote for whom (app/actions/ride-kudos.ts).
 */
export async function setRideKudosVote(
  eventId: string,
  vote: Omit<RideKudosVote, 'createdAt' | 'updatedAt'>,
  now: Date = new Date()
): Promise<RideKudosVote> {
  const at = now.toISOString();
  const build = (previous: RideKudosVote | null): RideKudosVote => {
    const next: RideKudosVote = {
      voterId: vote.voterId,
      nomineeId: vote.nomineeId,
      nomineeName: vote.nomineeName,
      reasons: sanitizeKudosReasons(vote.reasons),
      createdAt: previous?.createdAt || at,
      updatedAt: at,
    };
    // RTDB rejects undefined values: the note is left out when empty.
    if (vote.note?.trim()) next.note = vote.note.trim();
    return next;
  };

  if (isMockMode) {
    const next = build(mockStore[eventId]?.[vote.voterId] ?? null);
    mockStore[eventId] = { ...(mockStore[eventId] ?? {}), [vote.voterId]: next };
    return next;
  }

  const { getAdminDatabase } = await import('./admin');
  const node = getAdminDatabase().ref(`${RIDE_KUDOS_NODE}/${eventId}/${vote.voterId}`);
  const previous = toVote(vote.voterId, (await node.once('value')).val());
  const next = build(previous);
  await node.set(next);
  return next;
}
