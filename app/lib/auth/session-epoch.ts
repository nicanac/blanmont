/**
 * Revocation of stateless sessions (audit item 26).
 *
 * The session cookie is an HMAC-signed token that carries the member's roles and lives 14 days, so on
 * its own nothing can end it early: a demoted admin keeps the admin cookie, a deleted member keeps
 * the member pages, and a reset password leaves the old device signed in. Each member therefore has a
 * *session epoch* in the database (`sessionEpochs/<memberId>`, seconds since 1970): a token issued
 * before it is refused. Role change, admin password reset and member deletion move it to "now"; the
 * member signs in again and gets a token issued after it.
 *
 * Server only. The rules deny every client read and write, so the node is reachable through the Admin SDK
 * alone. Reads are cached 15 s per member (one RTDB read per member per quarter minute, not one per
 * request); the instance that revokes forgets its own cache at once, others catch up within the TTL.
 *
 * Fail open on purpose: when the database is not configured or the read throws, the signature and the
 * expiry still decide, exactly as before this module. A database outage must not sign every member out.
 *
 * proxy.ts does not call this (it runs a cheap signature check and holds no database): a revoked token
 * can reach a page, whose server-side guards (getSessionUser) then see no session and redirect to login.
 */
import { getRealAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';
import { isPractising } from '@/app/lib/practice-club/mode';
import { RecordIdSchema } from '@/app/lib/validation';
import type { SessionUser } from './session-token';

const EPOCH_NODE = 'sessionEpochs';
export const SESSION_EPOCH_CACHE_TTL_MS = 15_000;

const cache = new Map<string, { epoch: number; readAt: number }>();

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** The epoch of a member in seconds (0 = never revoked). Reads through a 15 s cache; 0 on any failure. */
export async function getSessionEpoch(memberId: string): Promise<number> {
  if (!RecordIdSchema.safeParse(memberId).success) return 0;
  const hit = cache.get(memberId);
  if (hit && Date.now() - hit.readAt < SESSION_EPOCH_CACHE_TTL_MS) return hit.epoch;
  if (!isAdminConfigured()) return 0;
  try {
    const snapshot = await getRealAdminDatabase().ref(`${EPOCH_NODE}/${memberId}`).once('value');
    const value = snapshot.val();
    const epoch = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    cache.set(memberId, { epoch, readAt: Date.now() });
    return epoch;
  } catch (error) {
    console.error('[session-epoch] read failed, signature and expiry decide:', error);
    return 0;
  }
}

/**
 * Ends every session of a member issued before now (all devices). Throws when the write fails, so the
 * caller can tell the admin that the old sessions are still open instead of reporting a revocation that
 * did not happen.
 */
export async function revokeMemberSessions(memberId: string): Promise<void> {
  if (!RecordIdSchema.safeParse(memberId).success) {
    throw new Error('Invalid member id for session revocation');
  }
  if (isPractising()) return; // An invented member has no session, and the officer keeps theirs.
  const epoch = nowSeconds();
  await getRealAdminDatabase().ref(`${EPOCH_NODE}/${memberId}`).set(epoch);
  cache.set(memberId, { epoch, readAt: Date.now() });
}

/** True when the token was issued before the member's epoch (a token issued in the same second stays valid). */
export async function isSessionRevoked(session: Pick<SessionUser, 'id' | 'iat'>): Promise<boolean> {
  const epoch = await getSessionEpoch(session.id);
  return epoch > 0 && session.iat < epoch;
}

/** Same roles, whatever the order or the shape (string or list): what decides whether a role change revokes. */
export function sameRoles(a: unknown, b: unknown): boolean {
  const normalise = (value: unknown): string =>
    (Array.isArray(value) ? value : value ? [value] : [])
      .map((role) => String(role))
      .sort()
      .join('|');
  return normalise(a) === normalise(b);
}

/** Test hook: forget every cached epoch. */
export function clearSessionEpochCache(): void {
  cache.clear();
}
