import { NextRequest, NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import {
  delegatedCotisationOnly,
  delegatedMemberChangeError,
  verifySectionRequest,
} from '@/app/lib/auth/admin-access';
import { uniqueRoles } from '@/app/constants/roles';
import { composeMemberName } from '@/app/lib/member-name';
import { RecordIdSchema } from '@/app/lib/validation';
import { emailTakenError } from '@/app/lib/auth/email-taken';
import { revokeMemberSessions, sameRoles } from '@/app/lib/auth/session-epoch';

/** Ends the member's open sessions; a failed write is reported to the caller, never hidden. */
async function revokeSessionsQuietly(id: string, why: string): Promise<boolean> {
  try {
    await revokeMemberSessions(id);
    return true;
  } catch (error) {
    console.error(`Could not revoke the sessions of ${id} after ${why}:`, error);
    return false;
  }
}

/** Checks Owner immunity (even against non-owner admins) and delegated section restrictions against stored record. */
async function delegatedDenial(
  user: Parameters<typeof delegatedMemberChangeError>[0],
  id: string,
  changes: Record<string, unknown>,
  options?: { isDelete?: boolean }
): Promise<NextResponse | null> {
  const stored = (await getAdminDatabase().ref(`members/${id}`).once('value')).val();
  const denial = delegatedMemberChangeError(user, stored, changes, options);
  return denial ? NextResponse.json({ error: denial }, { status: 403 }) : null;
}

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'members');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant membre invalide.' }, { status: 400 });
    }
    const db = getAdminDatabase();
    const snapshot = await db.ref(`members/${id}`).once('value');

    if (!snapshot.exists()) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }

    return NextResponse.json({ id, ...snapshot.val() });
  } catch (error) {
    console.error('Error fetching member:', error);
    return NextResponse.json({ error: 'Failed to fetch member' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'members');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant membre invalide.' }, { status: 400 });
    }
    const data = await request.json().catch(() => null);
    // "role/1" would be written by the Admin SDK as a deep path and slip past the key checks below.
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some((k) => /[/.$#[\]]/.test(k))) {
      return NextResponse.json({ error: 'Données invalides.' }, { status: 400 });
    }
    const db = getAdminDatabase();
    const stored = (await db.ref(`members/${id}`).once('value')).val();
    // `update` on a missing record would create a half-empty member.
    if (!stored) return NextResponse.json({ error: 'Ce membre n’existe plus.' }, { status: 404 });
    const denial = delegatedMemberChangeError(authCheck.user, stored, data);
    if (denial) {
      // An owner or admin account stays shielded from a delegate, except for its cotisation (the Secrétaire
      // records payments for everyone): write those fields alone and drop the rest of the form.
      const cotisation = delegatedCotisationOnly(authCheck.user, stored, data);
      if (!cotisation) return NextResponse.json({ error: denial }, { status: 403 });
      if (!cotisation.ok) return NextResponse.json({ error: cotisation.error }, { status: 400 });
      await db.ref(`members/${id}`).update({ ...cotisation.changes, updatedAt: new Date().toISOString() });
      return NextResponse.json({ success: true, cotisationOnly: true });
    }

    // Only a new address is checked: two records that already share one can still be saved.
    const sameEmail = String(data.email ?? '').trim().toLowerCase() === String(stored.email ?? '').trim().toLowerCase();
    const taken = sameEmail ? null : await emailTakenError(db, data.email, id);
    if (taken) return NextResponse.json({ error: taken }, { status: 400 });

    // `name` is the display name "Prénom Nom": keep it in step with the parts when the form sends them (#362).
    const nameFromParts =
      typeof data.firstName === 'string' || typeof data.lastName === 'string'
        ? composeMemberName(data.firstName, data.lastName)
        : '';

    const nextRoles = Array.isArray(data.role) ? uniqueRoles(data.role) : null;
    // Decided before the write: the roles the member signed in with are the ones on record right now.
    const rolesChanged = Boolean(nextRoles && !sameRoles(stored.role, nextRoles));
    await db.ref(`members/${id}`).update({
      ...data,
      ...(nameFromParts ? { name: nameFromParts } : {}),
      // Each role once: a save cleans the repeats older imports left (#262).
      ...(nextRoles ? { role: nextRoles } : {}),
      updatedAt: new Date().toISOString(),
    });

    // The session cookie carries the roles it was issued with: a changed role ends the member's open
    // sessions so the next sign-in picks the new ones up (a demoted admin keeps nothing for 14 days).
    if (rolesChanged) {
      const sessionsRevoked = await revokeSessionsQuietly(id, 'a role change');
      return NextResponse.json({ success: true, sessionsRevoked });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating member:', error);
    return NextResponse.json({ error: 'Failed to update member' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'members');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant membre invalide.' }, { status: 400 });
    }
    const denied = await delegatedDenial(authCheck.user, id, {}, { isDelete: true });
    if (denied) return denied;
    const db = getAdminDatabase();

    await db.ref(`members/${id}`).remove();
    // A deleted member's cookie would otherwise stay valid until it expires.
    const sessionsRevoked = await revokeSessionsQuietly(id, 'deletion');

    return NextResponse.json({ success: true, sessionsRevoked });
  } catch (error) {
    console.error('Error deleting member:', error);
    return NextResponse.json({ error: 'Failed to delete member' }, { status: 500 });
  }
}
