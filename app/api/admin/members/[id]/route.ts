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

    // `name` is the display name "Prénom Nom": keep it in step with the parts when the form sends them (#362).
    const nameFromParts =
      typeof data.firstName === 'string' || typeof data.lastName === 'string'
        ? composeMemberName(data.firstName, data.lastName)
        : '';

    await db.ref(`members/${id}`).update({
      ...data,
      ...(nameFromParts ? { name: nameFromParts } : {}),
      // Each role once: a save cleans the repeats older imports left (#262).
      ...(Array.isArray(data.role) ? { role: uniqueRoles(data.role) } : {}),
      updatedAt: new Date().toISOString(),
    });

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

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting member:', error);
    return NextResponse.json({ error: 'Failed to delete member' }, { status: 500 });
  }
}
