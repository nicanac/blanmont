import React from 'react';
import { getMembers } from '@/app/lib/firebase/members';
import MembersTable from './components/MembersTable';
import MembersHeader from './components/MembersHeader';
import { compareMembersByLastName } from '@/app/lib/member-name';
import MembersCoverageBar from './components/MembersCoverageBar';
import { membersCoverage } from './cotisation-split';

export const metadata = { title: 'Membres du Club · Admin' };

export const dynamic = 'force-dynamic';

export default async function AdminMembersPage(): Promise<React.ReactElement> {
  // Default order of the directory: Nom, then Prénom (#362).
  const members = (await getMembers()).sort(compareMembersByLastName);

  // Key figures of the command bar (the filter chips of the list carry the other counts).
  const coverage = membersCoverage(members);
  const figures = {
    total: coverage.total,
    paid: coverage.paid,
    pending: coverage.pending,
    withIce: coverage.withIce,
    withBadge: coverage.withBadge,
  };

  return (
    <div className="space-y-6">
      <MembersHeader figures={figures} />
      <MembersCoverageBar coverage={coverage} />
      <MembersTable initialMembers={members} />
    </div>
  );
}
