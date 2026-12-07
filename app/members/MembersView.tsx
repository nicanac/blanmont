import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, UsersIcon } from '@heroicons/react/24/outline';
import MemberCard from '../features/members/components/MemberCard';
import EmptyState from '../components/ui/EmptyState';
import { buttonVariants } from '../components/ui/Button';
import { SECTION_HEADLINE } from '../components/ui/sectionHeadline';
import { cn } from '../utils/cn';
import type { MembersDirectory } from '../features/members/lib/directory';
import DevelopSpotlight from './DevelopSpotlight';

/** The sections of the sheet, each printed with the map ink of its legend. */
export const DIRECTORY_SECTIONS = [
  {
    id: 'bureau',
    title: 'Le bureau',
    legend: 'Bureau',
    // One sentence per section, from the posts' own definitions (app/constants/roles.ts).
    intro: 'Ils représentent le club, tiennent ses comptes et ses adhésions, et préparent les assemblées.',
    ink: 'bg-brand',
  },
  {
    id: 'capitaines',
    title: 'Les capitaines de route',
    legend: 'Capitaines de route',
    intro: 'Ils encadrent les pelotons du week-end, pointent le Carré Vert et veillent à la sécurité des sorties.',
    ink: 'bg-vert',
  },
  {
    id: 'responsables',
    title: 'Les responsables',
    legend: 'Responsables',
    intro: 'Les autres postes du club, du calendrier à l’équipement, chacun tenu par un bénévole.',
    ink: 'bg-bistre',
  },
] as const satisfies ReadonlyArray<{
  id: keyof MembersDirectory;
  title: string;
  legend: string;
  intro: string;
  ink: string;
}>;

interface SectionHeadProps {
  id: string;
  title: string;
  legend?: string;
  intro: string;
  ink: string;
  count: number;
}

/** Section title printed like a line of the map legend: ink swatch, name, count, then what they do. */
function SectionHead({ id, title, intro, ink, count }: SectionHeadProps): React.ReactElement {
  return (
    <div className="grid gap-4 border-t-2 border-ink pt-5 lg:grid-cols-12 lg:items-end dark:border-snow-2">
      <h2 id={`${id}-title`} className={cn(SECTION_HEADLINE, 'flex items-baseline gap-4 lg:col-span-7')}>
        <span aria-hidden="true" className={cn('inline-block h-2.5 w-10 shrink-0 self-center', ink)} />
        <span>{title}</span>
        <span className="font-narrow text-lg font-bold tabular-nums text-ink-3 dark:text-snow-3">
          <span className="sr-only">, </span>
          {count}
        </span>
      </h2>
      <p className="max-w-[48ch] text-base leading-relaxed text-ink-2 lg:col-span-5 dark:text-snow-2">{intro}</p>
    </div>
  );
}

interface MembersViewProps {
  directory: MembersDirectory;
}

/**
 * The directory, laid out like a map sheet: the bureau as one large plate beside three captioned
 * ones, the road captains as a contact sheet, the other posts as an index. Each member is printed
 * once, in the highest section their roles give them.
 */
export default function MembersView({ directory }: MembersViewProps): React.ReactElement {
  const total = directory.bureau.length + directory.capitaines.length + directory.responsables.length;

  if (total === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <EmptyState
          icon={UsersIcon}
          title="Aucun membre encadrant pour l’instant"
          description="Le bureau et les capitaines de route apparaîtront ici dès que leurs rôles seront enregistrés."
        />
      </div>
    );
  }

  const [lead, ...bureau] = directory.bureau;

  return (
    <DevelopSpotlight className="mx-auto max-w-7xl space-y-20 px-4 py-14 sm:px-6 sm:py-20 lg:space-y-28 lg:px-8">
      {lead && (
        <section id="bureau" aria-labelledby="bureau-title" className="scroll-mt-24">
          <SectionHead {...DIRECTORY_SECTIONS[0]} count={directory.bureau.length} />
          <ul role="list" className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
            <MemberCard member={lead} variant="feature" className="reveal-plate lg:col-span-5" />
            {bureau.length > 0 && (
              <li className="lg:col-span-7">
                <ul role="list" className="grid gap-6 lg:h-full lg:content-between">
                  {bureau.map((member) => (
                    <MemberCard key={member.id} member={member} variant="bureau" className="reveal-slide" />
                  ))}
                </ul>
              </li>
            )}
          </ul>
        </section>
      )}

      {directory.capitaines.length > 0 && (
        <section id="capitaines" aria-labelledby="capitaines-title" className="scroll-mt-24">
          <SectionHead {...DIRECTORY_SECTIONS[1]} count={directory.capitaines.length} />
          <ul role="list" className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">
            {directory.capitaines.map((member) => (
              <MemberCard key={member.id} member={member} variant="plate" className="reveal" />
            ))}
          </ul>
        </section>
      )}

      {directory.responsables.length > 0 && (
        <section id="responsables" aria-labelledby="responsables-title" className="scroll-mt-24">
          <SectionHead {...DIRECTORY_SECTIONS[2]} count={directory.responsables.length} />
          {/* The index hangs on the right of the sheet, under the legend text, like a gazetteer. */}
          <div className="mt-6 grid gap-4 lg:grid-cols-12">
            <ul role="list" className="lg:col-span-7 lg:col-start-6">
              {directory.responsables.map((member) => (
                <MemberCard key={member.id} member={member} variant="row" className="reveal" />
              ))}
            </ul>
          </div>
        </section>
      )}

      <section
        aria-labelledby="rouler-title"
        className="corner-ticks grid gap-6 bg-paper-2 p-6 sm:p-10 lg:grid-cols-12 lg:items-end dark:bg-night-2"
      >
        <div className="lg:col-span-7">
          <h2 id="rouler-title" className={SECTION_HEADLINE}>
            Rouler avec eux
          </h2>
          <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
            Une sortie d’essai, sans engagement, avec l’un des groupes du samedi ou du dimanche. Un capitaine
            de route vous accueille au départ de la place de Blanmont.
          </p>
        </div>
        <div className="action-row flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
          <Link href="/rejoindre" className={cn(buttonVariants({ size: 'lg' }), 'group/cta')}>
            Réserver une sortie d’essai
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 group-hover/cta:translate-x-1"
              aria-hidden="true"
            />
          </Link>
          <Link href="/contact" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Écrire au comité
          </Link>
        </div>
      </section>
    </DevelopSpotlight>
  );
}
