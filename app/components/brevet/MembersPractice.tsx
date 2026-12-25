'use client';

import React from 'react';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { sortMembersByRole } from '@/app/constants/roles';
import { groupDirectory } from '@/app/features/members/lib/directory';
import type { PracticePerson } from '@/app/lib/brevet/world';
import MembersView, { DIRECTORY_SECTIONS } from '@/app/members/MembersView';

/** /members with the people of the practice: same cartouche, same sections. */
export default function MembersPractice({ people }: { people: PracticePerson[] }): React.ReactElement {
  const directory = groupDirectory(
    sortMembersByRole(people.map((p) => ({ id: p.id, name: p.name, role: p.role, bio: '', photoUrl: '' })))
  );
  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Membres"
        focus={{ x: 49, y: 53 }}
        title="Le peloton & le comité"
        description="Les bénévoles qui font tourner le club : le bureau, les capitaines qui encadrent les sorties du week-end et les responsables de chaque poste."
        legend={DIRECTORY_SECTIONS.map((section) => ({ term: section.legend, value: directory[section.id].length }))}
      />
      <MembersView directory={directory} />
    </div>
  );
}
