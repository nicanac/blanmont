'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CheckIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { STORAGE_PREFIX } from '@/app/lib/brevet/paths';
import type { RealStep } from '@/app/lib/brevet/real-steps';
import { isStandaloneDisplay, subscribeDisplayMode } from '@/app/lib/pwa/display-mode';
import { cn } from '@/app/utils/cn';

const INSTALLED = `${STORAGE_PREFIX}app-installed`;

/** The app was opened from the home screen on this device, now or before. Only the browser knows it. */
function readInstalled(): boolean {
  try {
    if (isStandaloneDisplay()) localStorage.setItem(INSTALLED, '1');
    return localStorage.getItem(INSTALLED) === '1';
  } catch {
    return isStandaloneDisplay();
  }
}

/** « Pour de vrai »: what the club's own data says is done. Nothing is ticked by hand. */
export function RealSteps({ steps }: { steps: RealStep[] }): React.ReactElement {
  const installed = useSyncExternalStore(subscribeDisplayMode, readInstalled, () => false);
  const list = steps.map((s) => (s.id === 'app' ? { ...s, done: installed } : s));
  const done = list.filter((s) => s.done).length;
  const first = list.find((s) => !s.done);
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-12">
      <div className="lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
      <h2 id="vrai-titre" className={SECTION_HEADLINE}>
        Pour de vrai
      </h2>
      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
        {done === list.length
          ? 'Tout est fait. Le club sait qui vous êtes, qui prévenir et quand vous roulez.'
          : 'Vos premiers pas sur le vrai site. Les cases se cochent d’elles-mêmes quand la chose est faite.'}
      </p>
      <p className="mt-2 text-sm font-semibold tabular-nums text-ink-3 dark:text-snow-3">
        {done} sur {list.length}
      </p>
      </div>
      <ul className="border-t lg:col-span-8 border-ink dark:border-snow-3">
        {list.map((step) => (
          <li key={step.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-4 dark:border-night-line">
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-sm border-2',
                step.done ? 'border-vert bg-vert text-white' : 'border-line-strong bg-white dark:border-night-line-strong dark:bg-night-2'
              )}
            >
              {step.done && <CheckIcon className="size-4" strokeWidth={3} aria-hidden="true" />}
              <span className="sr-only">{step.done ? 'Fait' : 'À faire'}</span>
            </span>
            <div className="min-w-0 flex-1 basis-52">
              <h3 className={cn('text-base font-bold', step.done && 'text-ink-3 dark:text-snow-3')}>{step.title}</h3>
              {!step.done && <p className="mt-0.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{step.why}</p>}
            </div>
            {!step.done && (
              <Link
                href={step.href}
                className={cn(buttonVariants({ variant: step.id === first?.id ? 'default' : 'outline', size: 'sm' }), 'max-sm:w-full')}
              >
                {step.action}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
