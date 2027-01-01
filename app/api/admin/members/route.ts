import { NextRequest, NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { delegatedMemberChangeError, verifySectionRequest } from '@/app/lib/auth/admin-access';
import { uniqueRoles } from '@/app/constants/roles';
import { avatarUrlOrDefault } from '@/app/lib/avatar';
import { composeMemberName, splitMemberName } from '@/app/lib/member-name';
import { emailTakenError } from '@/app/lib/auth/email-taken';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'members');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const data = await request.json();
    const denial = delegatedMemberChangeError(authCheck.user, { role: ['Member'] }, data);
    if (denial) {
      return NextResponse.json({ error: denial }, { status: 403 });
    }
    // Nom + Prénom (#362); a caller that only sends `name` gets it split.
    const parts =
      data.firstName || data.lastName
        ? { firstName: String(data.firstName ?? ''), lastName: String(data.lastName ?? '') }
        : splitMemberName(data.name);
    const name = composeMemberName(parts.firstName, parts.lastName);
    if (!name) {
      return NextResponse.json({ error: 'Nom et prénom obligatoires.' }, { status: 400 });
    }

    const db = getAdminDatabase();
    const taken = await emailTakenError(db, data.email);
    if (taken) return NextResponse.json({ error: taken }, { status: 400 });

    // Generate new member ID
    const membersRef = db.ref('members');
    const newMemberRef = membersRef.push();
    // Each role once (#262).
    const roles = uniqueRoles(data.role);

    const memberData = {
      name,
      firstName: parts.firstName.trim() || null,
      lastName: parts.lastName.trim() || null,
      email: String(data.email ?? '').trim() || null,
      phone: data.phone || null,
      bio: data.bio || '',
      photoUrl: avatarUrlOrDefault(data.photoUrl),
      photoPosition: data.photoPosition || null,
      role: roles.length > 0 ? roles : ['Member'],
      stravaId: data.stravaId || null,
      cotisation2026Status: data.cotisation2026Status || 'pending',
      cotisation2026PaidAt: data.cotisation2026PaidAt || null,
      ffbcLicenseNumber: data.ffbcLicenseNumber || null,
      iceContactName: data.iceContactName || null,
      iceContactPhone: data.iceContactPhone || null,
      iceRelationship: data.iceRelationship || null,
      preferredGroup: data.preferredGroup || 'B',
      createdAt: new Date().toISOString(),
    };

    await newMemberRef.set(memberData);

    return NextResponse.json({ success: true, id: newMemberRef.key });
  } catch (error) {
    console.error('Error creating member:', error);
    return NextResponse.json({ error: 'Failed to create member' }, { status: 500 });
  }
}
