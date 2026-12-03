import React from 'react';
import { getMembers } from '@/app/lib/firebase/members';
import MembersTable from './components/MembersTable';
import MembersHeader from './components/MembersHeader';
import { compareMembersByLastName } from '@/app/lib/member-name';

export const dynamic = 'force-dynamic';

export default async function AdminMembersPage(): Promise<React.ReactElement> {
  // Default order of the directory: Nom, then Prénom (#362).
  const members = (await getMembers()).sort(compareMembersByLastName);

  // Key figures of the command bar (the filter chips of the list carry the other counts).
  const figures = {
    total: members.length,
    paid: members.filter((m) => m.cotisation2026Status === 'paid').length,
    pending: members.filter((m) => !m.cotisation2026Status || m.cotisation2026Status === 'pending')
      .length,
    withIce: members.filter((m) => Boolean(m.iceContactPhone)).length,
    // A badge counts while its epoch is the current one (a revoked badge is gone).
    withBadge: members.filter((m) => m.badge && (m.badge.epoch ?? 0) === (m.tagEpoch ?? 0)).length,
  };

  return (
    <div className="space-y-6">
      <MembersHeader figures={figures} />
      <MembersTable initialMembers={members} />
    </div>
  );
}
