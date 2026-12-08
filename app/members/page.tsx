import React from 'react';
import type { Metadata } from 'next';
import { getMembers } from '../lib/firebase';
import MembersView, { DIRECTORY_SECTIONS } from './MembersView';
import { SheetHeader } from '../components/carte/SheetHeader';
import { sortMembersByRole } from '../constants/roles';
import { groupDirectory } from '../features/members/lib/directory';

export const revalidate = 60; // ISR every 60 seconds

export const metadata: Metadata = {
  title: 'Le bureau et les capitaines de route',
  description:
    'Le bureau, les capitaines de route et les responsables bénévoles du Club Cyclo Saint-Martin de Blanmont.',
};

export default async function MembersPage(): Promise<React.ReactElement> {
  // Members who hold a role (bureau, capitaines, responsables), most important posts first.
  // Strip private PII (email, phone, ICE, bloodGroup, FFBC, authUid, tagEpoch) before RSC serialization.
  const publicMembers = (await getMembers()).map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    bio: m.bio ?? '',
    photoUrl: m.photoUrl ?? '',
    ...(m.photoPosition ? { photoPosition: m.photoPosition } : {}),
    ...(m.stravaId ? { stravaId: m.stravaId } : {}),
  }));
  const directory = groupDirectory(sortMembersByRole(publicMembers));

  return (
    <main className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Membres"
        focus={{ x: 49, y: 53 }}
        title="Le peloton & le comité"
        description={`Les bénévoles qui font tourner le Club Cyclo Saint-Martin de Blanmont : le bureau, les capitaines qui encadrent les sorties du week-end et les responsables de chaque poste.`}
        legend={DIRECTORY_SECTIONS.map((section) => ({
          term: section.legend,
          value: directory[section.id].length,
        }))}
      >
        <nav aria-label="Sections de la page" className="mt-6">
          <ul role="list" className="flex flex-wrap gap-x-6 gap-y-2">
            {DIRECTORY_SECTIONS.filter((section) => directory[section.id].length > 0).map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="group inline-flex min-h-11 items-center gap-2.5 font-narrow text-sm font-bold uppercase tracking-[0.1em] text-ink transition-colors duration-150 hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft"
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-1.5 w-6 origin-left transition-transform duration-300 ease-plot group-hover:scale-x-150 ${section.ink}`}
                  />
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </SheetHeader>

      <MembersView directory={directory} />
    </main>
  );
}
