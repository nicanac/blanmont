import React from 'react';
import { getMembers } from '@/app/lib/firebase/members';
import MembersTable from './components/MembersTable';
import MembersHeader from './components/MembersHeader';
import { compareMembersByLastName } from '@/app/lib/member-name';

export const dynamic = 'force-dynamic';

export default async function AdminMembersPage(): Promise<React.ReactElement> {
  // Default order of the directory: Nom, then Prénom (#362).
  const members = (await getMembers()).sort(compareMembersByLastName);

  return (
    <div className="space-y-6">
      {/* Header with Tutorial & New Member Actions */}
      <MembersHeader memberCount={members.length} />

      {/* Members Table */}
      <MembersTable initialMembers={members} />
    </div>
  );
}
