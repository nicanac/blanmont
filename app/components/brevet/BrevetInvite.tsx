'use client';

import React from 'react';
import { ArrowRightIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { BREVET_EXAM, BREVET_HOME, missionHref } from '@/app/lib/brevet/paths';
import { cn } from '@/app/utils/cn';
import { Landmark } from './Stamp';
import { useBrevetProgress } from './use-progress';

/**
 * The invitation to « Le Brevet » on a member's home page: one line, never a window, and gone for good once put away
 * or once the brevet is won. Only for members: a visitor meets the club first.
 */
export function BrevetInvite(): React.ReactElement | null {
  const { progress, ready, offline, isMember, update } = useBrevetProgress();
  if (!ready || offline || !isMember || progress.exam || progress.inviteHidden) return null;
  const stamps = CATALOGUE.filter((m) => progress.stamps[m.id]).length;
  const next = CATALOGUE.find((m) => !progress.stamps[m.id]);
  const control = next?.control ?? ROUTE.controls.length - 1;
  return (
    <aside aria-label="Le Brevet" className="border-b border-line bg-paper-2 text-ink dark:border-night-line dark:bg-night-2 dark:text-snow">
      <div className="mx-auto flex max-w-7xl items-center gap-x-4 gap-y-3 px-4 py-3 max-sm:flex-wrap sm:gap-x-6 sm:px-6 lg:px-8">
        <span className="flex size-12 shrink-0 items-center justify-center border border-dashed border-bistre bg-white text-bistre-ink dark:bg-night-3 dark:text-bistre-soft" aria-hidden="true">
          <Landmark control={control} className="size-7" />
        </span>
        <p className="min-w-0 flex-1 text-sm leading-snug sm:text-base">
          <strong className="block font-semiwide font-extrabold sm:inline">
            {stamps === 0 ? (
              'Le site du club, en une boucle.'
            ) : next ? (
              <>
                Prochain contrôle : <span className="whitespace-nowrap">{ROUTE.controls[control].name}.</span>
              </>
            ) : (
              'Il ne reste que l’arrivée.'
            )}
          </strong>{' '}
          <span className="text-ink-2 dark:text-snow-2">
            {stamps === 0
              ? `${CATALOGUE.length} villages, ${CATALOGUE.length} gestes à essayer sans risque.`
              : next
                ? `${next.title}, ${next.minutes} min.`
                : 'Le grand samedi, et le diplôme est à vous.'}
          </span>
        </p>
        <button
          type="button"
          aria-label="Ne plus proposer le Brevet"
          onClick={() => update((p) => ({ ...p, inviteHidden: true }))}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-paper hover:text-ink sm:order-last dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
        >
          <XMarkIcon className="size-5" aria-hidden="true" />
        </button>
        <a href={stamps === 0 ? BREVET_HOME : next ? missionHref(next.id) : BREVET_EXAM} className={cn(buttonVariants({ variant: 'outline' }), 'min-h-11 max-sm:w-full')}>
          {stamps === 0 ? 'Découvrir le Brevet' : next ? 'Continuer' : 'Passer l’épreuve'}
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}
