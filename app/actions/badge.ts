'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser, isSessionAdmin } from '../lib/auth/session';
import { isOwnerEmail, isSessionOwner } from '../lib/auth/session-token';
import { requireSectionAccess } from '../lib/auth/admin-access';
import { checkIsAdmin } from '../utils/auth';
import { getBadgeStatus, getBadgeTargetMember, markBadgeIssued, revokeBadge } from '../lib/badge';
import { signMemberTag } from '../lib/pointage-tag-server';
import { recordActivity } from '../lib/logging/activityLogger';
import { RecordIdSchema } from '../lib/validation';

type Ok<T = object> = ({ success: true } & T) | { success: false; error: string };

export interface BadgeInfo {
  memberId: string;
  /** Signature to write on the tag; null when the server has no signing key. */
  sig: string | null;
  epoch: number;
  issuedAt: string | null;
}

/**
 * Who the action is about: the session member, or (members section only) the member in `memberId`.
 * A member never reaches another member's badge.
 */
async function resolveTarget(memberId: unknown): Promise<Ok<{ id: string; admin: { id: string; name: string; role: string[] } | null }>> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: 'Vous devez être connecté.' };
  if (memberId === undefined || memberId === null || memberId === session.id) {
    return { success: true, id: session.id, admin: null };
  }
  const id = RecordIdSchema.safeParse(memberId);
  if (!id.success) return { success: false, error: 'Membre inconnu.' };
  const admin = await requireSectionAccess('members');
  const targetMember = await getBadgeTargetMember(id.data);
  if (targetMember) {
    if (isOwnerEmail(targetMember.email) && !isSessionOwner(admin)) {
      return { success: false, error: 'Seul le propriétaire du site peut gérer le badge de ce compte.' };
    }
    if (
      checkIsAdmin({
        id: id.data,
        name: '',
        username: targetMember.email ?? id.data,
        role: targetMember.role,
        email: targetMember.email ?? undefined,
      }) &&
      !isSessionAdmin(admin)
    ) {
      return { success: false, error: 'Seul un administrateur peut gérer le badge d’un administrateur.' };
    }
  }
  return { success: true, id: id.data, admin: { id: admin.id, name: admin.name, role: admin.role } };
}

const log = (target: { id: string; admin: { id: string; name: string; role: string[] } | null }, action: string, title: string, metadata: Record<string, unknown>): Promise<void> =>
  recordActivity({
    category: 'admin',
    action,
    title,
    user: target.admin ? { isAuthenticated: true, userId: target.admin.id, userName: target.admin.name, role: target.admin.role } : { isAuthenticated: true, userId: target.id },
    metadata: { memberId: target.id, ...metadata },
  }).then(() => undefined, () => undefined);

/** What a tag for this member must say, plus its state. Own badge without `memberId`; another member's from the members section. */
export async function getBadgeInfoAction(memberId?: string): Promise<Ok<{ badge: BadgeInfo }>> {
  const target = await resolveTarget(memberId);
  if (!target.success) return target;
  const status = await getBadgeStatus(target.id);
  if (!status) return { success: false, error: 'Membre introuvable.' };
  return { success: true, badge: { memberId: target.id, sig: signMemberTag(target.id, undefined, status.epoch), epoch: status.epoch, issuedAt: status.issuedAt } };
}

/** A tag was written for `epoch`: remember it (the members bar counts issued badges). */
export async function markBadgeIssuedAction(epoch: unknown, memberId?: string): Promise<Ok> {
  const target = await resolveTarget(memberId);
  if (!target.success) return target;
  if (typeof epoch !== 'number' || !Number.isInteger(epoch) || epoch < 0) return { success: false, error: 'Badge invalide.' };
  if (!(await markBadgeIssued(target.id, epoch))) return { success: false, error: 'Ce badge a été révoqué entre-temps : réécrivez-le.' };
  await log(target, 'admin:badge_issued', `Badge NFC écrit pour ${target.id}`, { epoch });
  revalidatePath('/admin/members');
  return { success: true };
}

/** Lost badge: every older tag of the member stops working at once. Resolves the new badge to write. */
export async function revokeBadgeAction(memberId?: string): Promise<Ok<{ badge: BadgeInfo }>> {
  const target = await resolveTarget(memberId);
  if (!target.success) return target;
  const epoch = await revokeBadge(target.id);
  if (epoch === null) return { success: false, error: 'Membre introuvable.' };
  await log(target, 'admin:badge_revoked', `Badge NFC révoqué pour ${target.id}`, { epoch });
  revalidatePath('/admin/members');
  revalidatePath('/profile/pass');
  return { success: true, badge: { memberId: target.id, sig: signMemberTag(target.id, undefined, epoch), epoch, issuedAt: null } };
}
