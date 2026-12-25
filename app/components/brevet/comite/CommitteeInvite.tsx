'use client';

import React from 'react';
import { ArrowRightIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { adminCardClass } from '@/app/admin/components/admin-ui';
import { buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { COMMITTEE_EXAM, COMMITTEE_HOME, committeeHref } from '@/app/lib/brevet/paths';
import { cardsFor } from '@/app/lib/comite/cards';
import { cn } from '@/app/utils/cn';
import { useBrevetProgress } from '../use-progress';
import { CloverIcon } from './CloverIcon';
import { usePracticeRun } from './PracticeStrip';

/**
 * The invitation on an officer's dashboard: one line, gone for good once put away or once the diploma is won, and never
 * during a practice, where the dashboard is the one of the invented club.
 */
export function CommitteeInvite({ access }: { access: MyAdminAccess }): React.ReactElement | null {
  const { progress, ready, offline, update } = useBrevetProgress('committee');
  const practising = usePracticeRun() !== null;
  if (practising || !ready || offline || progress.exam || progress.inviteHidden) return null;
  const cards = cardsFor(access);
  const next = cards.find((m) => !progress.stamps[m.id]);
  const done = cards.filter((m) => progress.stamps[m.id]).length;
  return (
    <aside aria-label="Le Brevet du comité" className={cn(adminCardClass, 'flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:flex-nowrap')}>
      <CloverIcon className="size-8 shrink-0 text-brand dark:text-brand-soft" />
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <strong className="font-semiwide font-extrabold">
          {done === 0 ? 'Apprenez l’administration sans rien casser.' : next ? `Prochaine étape : ${next.title}.` : 'Il ne reste que la semaine du comité.'}
        </strong>{' '}
        <span className="text-ink-2 dark:text-snow-2">
          {done === 0
            ? `${cards.length} étapes dans les vrais écrans, sur un club inventé.`
            : next
              ? `${done} sur ${cards.length}, encore ${next.minutes} minutes pour celle-ci.`
              : 'L’épreuve, et le diplôme est à vous.'}
        </span>
      </p>
      <a href={done === 0 ? COMMITTEE_HOME : next ? committeeHref(next.id) : COMMITTEE_EXAM} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'max-sm:order-last max-sm:w-full')}>
        {done === 0 ? 'Découvrir le Brevet du comité' : next ? 'Continuer' : 'Passer l’épreuve'}
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </a>
      <button
        type="button"
        aria-label="Ne plus proposer le Brevet du comité"
        onClick={() => update((p) => ({ ...p, inviteHidden: true }))}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-paper-2 hover:text-ink sm:size-9 dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
      >
        <XMarkIcon className="size-5" aria-hidden="true" />
      </button>
    </aside>
  );
}
