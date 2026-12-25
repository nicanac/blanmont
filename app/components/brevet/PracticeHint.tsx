'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { missionFor } from '@/app/lib/brevet/catalogue';
import { isPractising } from '@/app/lib/brevet/gate';
import { missionHref } from '@/app/lib/brevet/paths';

/** In the margin of a page that a mission teaches: the way to try it without consequence. */
export function PracticeHint(): React.ReactElement | null {
  const mission = missionFor(usePathname() ?? '');
  if (!mission || isPractising()) return null;
  return (
    <a
      href={missionHref(mission.id)}
      title={`Le Brevet : ${mission.title}`}
      className="-my-3 inline-flex min-h-11 items-center text-brand-strong underline decoration-1 underline-offset-4 hover:decoration-2 dark:text-brand-soft"
    >
      S’entraîner sur cette page
    </a>
  );
}
