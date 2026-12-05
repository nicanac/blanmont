import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '../ui/Button';
import { cn } from '@/app/utils/cn';
import GroupList from '../shared/GroupList';
import { TRIAL_RIDES_WORD, TRIAL_RIDES_WORD_CAPITAL } from '@/app/constants/trial-rides';
import { meetingHeadline, type WeekendTimes } from '@/app/lib/weekendSchedule';

function waypoints(times: WeekendTimes): Array<{ title: string; text: React.ReactNode }> {
  return [
    {
      title: 'Choisissez votre groupe',
      text: (
        <>
          <GroupList withPaces />. En cas d’hésitation, le groupe le plus modéré.
        </>
      ),
    },
    {
      title: meetingHeadline(times),
      text: `Un samedi, Place de Blanmont, un quart d’heure avant le départ de ${times.saturdayDeparture} : le comité vous accueille.`,
    },
    {
      title: 'Un capitaine vous parraine',
      text: 'Il vous explique les relais et les trajectoires, et vous garde à l’abri du vent dans les roues.',
    },
    {
      title: 'Vous décidez',
      text: `Après ${TRIAL_RIDES_WORD} sorties d’essai gratuites : affiliation FFBC, tenue du club et Carré Vert.`,
    },
  ];
}

/**
 * The four steps of a first ride drawn as a route with numbered waypoints (dashed red line):
 * one source for the home page and /rejoindre, so the path is said once.
 */
export function JoinWaypoints({
  times,
  className,
}: {
  times: WeekendTimes;
  className?: string;
}): React.ReactElement {
  return (
    <div className={cn('relative', className)}>
      <span
        aria-hidden="true"
        className="absolute left-[11px] top-3 block h-[calc(100%-1.5rem)] border-l-2 border-dashed border-brand sm:hidden lg:left-3 lg:right-3 lg:top-[11px] lg:block lg:h-0 lg:border-l-0 lg:border-t-2 dark:border-brand-soft"
      />
      <ol className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
        {waypoints(times).map((step, i) => (
          <li key={step.title} className="reveal relative pl-10 lg:pl-0 lg:pt-12">
            <span
              aria-hidden="true"
              className="absolute left-0 top-0 flex size-6 items-center justify-center rounded-full border-2 border-brand bg-paper-2 font-narrow text-xs font-extrabold tabular-nums text-ink dark:border-brand-soft dark:bg-night-3 dark:text-snow"
            >
              {i + 1}
            </span>
            <h3 className="font-semiwide text-lg font-extrabold uppercase leading-tight">
              {step.title}
            </h3>
            <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              {step.text}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The trial-ride path drawn as a route with four waypoints on the recessed sheet. Red is
 * the route line and the one action ("Réserver ma sortie d'essai"), never a wash (#312).
 * The meeting step follows the seasonal Saturday departure (summer morning, winter 13h00).
 */
export default function JoinRoute({ times }: { times: WeekendTimes }): React.ReactElement {
  return (
    <section
      aria-labelledby="rejoindre-title"
      className="relative overflow-hidden border-t border-ink bg-paper-2 text-ink dark:border-night-line-strong dark:bg-night-3 dark:text-snow"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-24 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <h2
            id="rejoindre-title"
            className="reveal text-balance font-wide text-[clamp(2.3rem,5.4vw,4.75rem)] font-extrabold uppercase leading-[0.9] lg:col-span-8"
          >
            Venez rouler avec nous
          </h2>
          <p className="max-w-[40ch] text-base leading-relaxed text-ink-2 lg:col-span-4 dark:text-snow-2">
            {TRIAL_RIDES_WORD_CAPITAL} sorties d&apos;essai gratuites et encadrées, sans engagement.
            Votre vélo, un casque, et l&apos;envie de rouler en groupe.
          </p>
        </div>

        <JoinWaypoints times={times} className="mt-14" />

        <div className="action-row mt-14 flex flex-wrap items-center gap-4">
          <Link href="/rejoindre" className={cn(buttonVariants({ size: 'lg' }), 'group gap-2.5')}>
            Réserver ma sortie d&apos;essai
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
          <Link href="/le-club" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Découvrir le club
          </Link>
        </div>
      </div>
    </section>
  );
}
