'use client';

import React, { useSyncExternalStore } from 'react';
import { COMMITTEE_HOME } from '@/app/lib/brevet/paths';
import { leavePractice, practiceRun } from '@/app/lib/practice-club/tab';

const never = (): (() => void) => () => {};

/** The practice club this tab shows, null on the real club (and on the server). */
export const usePracticeRun = (): string | null => useSyncExternalStore(never, practiceRun, () => null);

/** At the head of every back-office page of a practice: this is not the real club. */
export function PracticeStrip(): React.ReactElement | null {
  if (!usePracticeRun()) return null;
  return (
    <div
      id="ccb-practice"
      data-brevet-coach
      className="relative flex min-h-9 items-center justify-center gap-3 bg-ink px-4 text-center text-xs font-semibold text-snow print:hidden dark:bg-night-3"
    >
      <span>
        Entraînement sur un club inventé : <span className="font-normal text-snow-2">rien n’est envoyé, rien n’est enregistré au club.</span>
      </span>
      <a
        href={COMMITTEE_HOME}
        onClick={(event) => {
          event.preventDefault();
          void leavePractice(COMMITTEE_HOME);
        }}
        className="inline-flex min-h-9 shrink-0 items-center font-bold underline underline-offset-4 max-lg:min-h-11"
      >
        Quitter
      </a>
    </div>
  );
}
