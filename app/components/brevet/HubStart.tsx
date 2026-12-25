'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { BREVET_CERTIFICATE, BREVET_EXAM, BREVET_FREE, BREVET_REVIEW, missionHref } from '@/app/lib/brevet/paths';
import { dueCards, type BrevetProgress, type StampLevel } from '@/app/lib/brevet/progress';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { cn } from '@/app/utils/cn';
import { formatKm, pluralize } from '@/app/utils/format';
import { useHubProgress } from './HubProgress';

interface Way {
  href: string;
  label: string;
}

/** The one thing to do next, and what else is possible. */
export function waysOf(progress: BrevetProgress, today: string): { main: Way; other?: Way } {
  const next = CATALOGUE.find((m) => !progress.stamps[m.id]);
  const due = dueCards(progress, today).length;
  const review: Way | undefined = due > 0 ? { href: BREVET_REVIEW, label: `Réviser ${pluralize(due, 'question')}` } : undefined;
  if (progress.exam) return { main: review ?? { href: BREVET_CERTIFICATE, label: 'Voir mon diplôme' }, other: review ? { href: BREVET_CERTIFICATE, label: 'Mon diplôme' } : { href: BREVET_FREE, label: 'Sortie libre' } };
  if (!next) return { main: { href: BREVET_EXAM, label: 'Rouler le grand samedi' }, other: review };
  if (Object.keys(progress.stamps).length === 0) return { main: { href: missionHref(next.id), label: 'Prendre le départ' }, other: { href: BREVET_EXAM, label: 'Je connais le site : à l’épreuve' } };
  return { main: { href: missionHref(next.id), label: `Vers ${ROUTE.controls[next.control].name}` }, other: review };
}

export function HubStart(): React.ReactElement {
  const { progress } = useHubProgress();
  const { main, other } = waysOf(progress, brusselsTodayIso());
  // Page loads, not soft navigations: a practice stands in for the server until its page is left.
  return (
    <>
      <a href={main.href} className={cn(buttonVariants({ size: 'lg' }), 'max-w-full')} data-brevet-continue>
        <span className="truncate">{main.label}</span>
        <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
      </a>
      {other && (
        <a href={other.href} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          {other.label}
        </a>
      )}
    </>
  );
}

const INK: Record<StampLevel, string> = { 3: 'bg-brand-vif', 2: 'bg-hydro', 1: 'bg-bistre' };

/** The course as a scale bar: a segment per control, inked with the level of its stamp. */
export function HubScale(): React.ReactElement {
  const { progress, isMember, ready, offline } = useHubProgress();
  const done = CATALOGUE.filter((m) => progress.stamps[m.id]);
  const km = done.reduce((sum, m) => sum + ROUTE.controls[m.control].km - ROUTE.controls[m.control - 1].km, 0) + (progress.exam ? ROUTE.totalKm - ROUTE.controls[11].km : 0);
  return (
    <div>
      <div
        className="flex h-3 border border-ink dark:border-snow-3"
        role="img"
        aria-label={`${done.length} contrôles tamponnés sur ${CATALOGUE.length}${progress.exam ? ', épreuve réussie' : ''}`}
      >
        {CATALOGUE.map((m) => {
          const stamp = progress.stamps[m.id];
          const [from, to] = [ROUTE.controls[m.control - 1].km, ROUTE.controls[m.control].km];
          return (
            <span
              key={m.id}
              className={cn('min-w-2 grow-(--km) basis-0 border-r border-ink dark:border-snow-3', stamp && INK[stamp.level])}
              style={{ '--km': String(to - from) } as React.CSSProperties}
            />
          );
        })}
        <span className={cn('min-w-2 grow-[3.8] basis-0', progress.exam && 'bg-brand-vif')} />
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm text-ink-2 tabular-nums dark:text-snow-2">
        <span>
          <strong className="text-ink dark:text-snow">{formatKm(km) ?? '0'} km</strong> sur {formatKm(ROUTE.totalKm)}, {done.length} {done.length > 1 ? 'tampons' : 'tampon'}
        </span>
        {ready && !isMember && (
          <span>
            Votre carnet reste dans ce navigateur.{' '}
            <Link href="/login?redirect=/brevet" className="font-semibold text-brand-strong underline underline-offset-4 dark:text-brand-soft">
              Se connecter
            </Link>
          </span>
        )}
        {ready && isMember && offline && <span role="status">Pas encore enregistré au club : gardé dans ce navigateur.</span>}
      </p>
    </div>
  );
}
