/**
 * Member badge state (docs/nfc-badges.md). Server only.
 *
 * - `members/{id}/tagEpoch`: how many times the member's badges were revoked (absent = 0). It goes
 *   into the tag signature (pointage-tag-server.ts), so bumping it kills every older tag of that member.
 * - `members/{id}/badge`: `{ issuedAt, epoch }`, set when a tag was written for the current epoch.
 */
import { getAdminDatabase } from '@/app/lib/firebase/admin';

export interface BadgeStatus {
  epoch: number;
  /** ISO date a tag was last written for the current epoch, or null. */
  issuedAt: string | null;
}

const toEpoch = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

/** Current epoch of a member (0 when never revoked). */
export async function getTagEpoch(memberId: string): Promise<number> {
  const snap = await getAdminDatabase().ref(`members/${memberId}/tagEpoch`).once('value');
  return toEpoch(snap.val());
}

/** Target member role & email for RBAC checks on delegated/admin badge actions. */
export async function getBadgeTargetMember(
  memberId: string
): Promise<{ role?: string[] | string; email?: string | null } | null> {
  const snap = await getAdminDatabase().ref(`members/${memberId}`).once('value');
  if (!snap.exists()) return null;
  const val = snap.val() as { role?: string[] | string; email?: string | null };
  return { role: val?.role, email: val?.email ?? null };
}

/** Epoch and issue date of a member, or null when the member does not exist. */
export async function getBadgeStatus(memberId: string): Promise<BadgeStatus | null> {
  const snap = await getAdminDatabase().ref(`members/${memberId}`).once('value');
  if (!snap.exists()) return null;
  const member = snap.val() as { tagEpoch?: unknown; badge?: { issuedAt?: unknown; epoch?: unknown } };
  const epoch = toEpoch(member.tagEpoch);
  const badge = member.badge;
  const issuedAt = badge && toEpoch(badge.epoch) === epoch && typeof badge.issuedAt === 'string' ? badge.issuedAt : null;
  return { epoch, issuedAt };
}

/** Revokes every tag of the member: bumps the epoch and forgets the issue date. Resolves the new epoch, or null for an unknown member. */
export async function revokeBadge(memberId: string): Promise<number | null> {
  const db = getAdminDatabase();
  // A transaction on a missing member would create a phantom record: check first.
  if (!(await db.ref(`members/${memberId}`).once('value')).exists()) return null;
  const result = await db.ref(`members/${memberId}/tagEpoch`).transaction((current: unknown) => toEpoch(current) + 1);
  await db.ref(`members/${memberId}/badge`).remove();
  return toEpoch(result.snapshot.val());
}

/** Records that a tag was written for `epoch`. False when the epoch is stale (revoked meanwhile) or the member is unknown. */
export async function markBadgeIssued(memberId: string, epoch: number): Promise<boolean> {
  const status = await getBadgeStatus(memberId);
  if (!status || status.epoch !== epoch) return false;
  await getAdminDatabase().ref(`members/${memberId}/badge`).set({ issuedAt: new Date().toISOString(), epoch });
  return true;
}
