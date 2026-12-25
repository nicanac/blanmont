'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { committeeHref } from '@/app/lib/brevet/paths';
import { committeeMissionFor } from '@/app/lib/comite/cards';
import { CloverIcon } from './CloverIcon';
import { usePracticeRun } from './PracticeStrip';

/** Beside the title of a back-office page: its stage of « Le Brevet du comité », on the invented club. */
export function CommitteeHint(): React.ReactElement | null {
  const mission = committeeMissionFor(usePathname() ?? '');
  const practising = usePracticeRun() !== null;
  if (!mission || practising) return null;
  return (
    <a
      href={committeeHref(mission.id)}
      title={`Le Brevet du comité : ${mission.title}`}
      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-current sm:min-h-6 dark:text-snow-2 dark:decoration-night-line-strong dark:hover:text-snow"
    >
      <CloverIcon className="size-4 shrink-0 text-brand dark:text-brand-soft" />
      S’entraîner sur cette page
    </a>
  );
}
