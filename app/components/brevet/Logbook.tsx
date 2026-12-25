'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { ACTS, CATALOGUE, type MissionCard } from '@/app/lib/brevet/catalogue';
import { climbOf, ROUTE } from '@/app/lib/brevet/course';
import { missionHref } from '@/app/lib/brevet/paths';
import type { Stamp as StampData } from '@/app/lib/brevet/progress';
import { cn } from '@/app/utils/cn';
import { formatKm, formatMeters } from '@/app/utils/format';
import { useHubProgress } from './HubProgress';
import { RideMap, type RideMapHandle } from './RideMap';
import { Landmark, LEVELS, Stamp } from './Stamp';

/** Where the rider is when the reading line is at `line`: `marks` are the heights of the start and of each page. */
export function rideOf(marks: readonly number[], line: number): number {
  if (line <= marks[0]) return 0;
  for (let i = 1; i < marks.length; i++) {
    if (line < marks[i]) return i - 1 + (line - marks[i - 1]) / (marks[i] - marks[i - 1]);
  }
  return marks.length - 1;
}

/** The logbook of the course: as its pages go by, the rider follows the real road from village to village. */
export function Logbook(): React.ReactElement {
  const { progress } = useHubProgress();
  const map = useRef<RideMapHandle>(null);
  const holder = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const next = CATALOGUE.find((m) => !progress.stamps[m.id]);

  useEffect(() => {
    let frame = 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const read = (): void => {
      frame = 0;
      if (!list.current || !holder.current) return;
      const pages = [...list.current.querySelectorAll('[data-page]')].map((p) => {
        const { top, height } = p.getBoundingClientRect();
        return top + Math.min(height / 2, 140);
      });
      const { top, bottom } = list.current.getBoundingClientRect();
      // Beside the pages the map leaves the whole height to read; above them (phone), only what is under it.
      const under = holder.current.getBoundingClientRect();
      const from = window.innerWidth >= 1024 ? 64 : under.bottom;
      const line = from + (window.innerHeight - from) * 0.42;
      const t = rideOf([top - 80, ...pages, bottom + 40], line);
      map.current?.ride(still.matches ? Math.round(t) : t);
      setCurrent(Math.round(t));
    };
    const ask = (): void => {
      if (frame === 0) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, []);

  const stamped = new Set(CATALOGUE.filter((m) => progress.stamps[m.id]).map((m) => m.control));
  return (
    <section id="carnet" aria-labelledby="carnet-titre" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-12 sm:px-6 sm:pt-16 lg:px-8">
      <h2 id="carnet-titre" className={SECTION_HEADLINE}>
        Le carnet de route
      </h2>
      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
        Onze villages, onze contrôles. À chacun, vous faites pour de bon un geste du club, dans les vraies pages du site mais
        avec des données inventées. Rien de ce que vous touchez n’arrive au club.
      </p>
      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-10">
        <div ref={holder} className="sticky top-16 z-10 -mx-4 self-start sm:-mx-6 lg:top-20 lg:mx-0">
          <RideMap
            ref={map}
            stamped={stamped}
            arrived={progress.exam !== undefined}
            current={current > 11 ? 0 : current}
            className="h-[38svh] border-y border-ink lg:neatline lg:h-[calc(100svh-6.5rem)] lg:max-h-[46rem] lg:border dark:border-night-line-strong"
          />
        </div>
        <div ref={list} className="min-w-0">
          {([1, 2, 3] as const).map((act) => (
            <React.Fragment key={act}>
              <h3 className="border-b-2 border-ink pb-2 pt-9 font-semiwide text-lg font-extrabold first:pt-6 lg:first:pt-0 dark:border-snow-2">
                {ACTS[act]}
              </h3>
              <ol>
                {CATALOGUE.filter((m) => m.act === act).map((m) => (
                  <Page key={m.id} card={m} stamp={progress.stamps[m.id]} isNext={m.id === next?.id} here={current === m.control} />
                ))}
              </ol>
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

function Page({ card, stamp, isNext, here }: { card: MissionCard; stamp?: StampData; isNext: boolean; here: boolean }): React.ReactElement {
  const village = ROUTE.controls[card.control];
  const from = ROUTE.controls[card.control - 1];
  return (
    <li
      id={`controle-${card.control}`}
      data-page
      className="scroll-mt-[calc(38svh+5rem)] border-b border-line py-7 lg:scroll-mt-28 lg:py-9 dark:border-night-line"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-x-5 sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-x-8">
        <div className="min-w-0">
          <h4 className="font-semiwide text-xl font-extrabold leading-tight text-balance sm:text-2xl">{card.title}</h4>
          <p className="mt-1.5 font-narrow text-sm font-semibold tabular-nums text-ink-3 dark:text-snow-3">
            <span className={cn('transition-colors duration-300', here && 'text-brand-strong dark:text-brand-soft')}>
              {card.control}. {village.name}
            </span>
            {' · '}km {formatKm(village.km)} · {formatMeters(village.alt)} m
          </p>
          <p className="mt-3 text-base leading-relaxed text-ink-2 dark:text-snow-2">{card.promise}</p>
        </div>
        <div
          className={cn(
            'relative flex aspect-square items-center justify-center self-start border bg-white dark:bg-night-2',
            stamp ? 'border-line-strong dark:border-night-line-strong' : 'border-dashed border-line-strong dark:border-night-line-strong'
          )}
        >
          {stamp ? (
            <Stamp control={card.control} level={stamp.level} date={stamp.doneAt} className="absolute -inset-1 size-[calc(100%+0.5rem)]" />
          ) : (
            <Landmark control={card.control} className="size-1/2 text-line-strong dark:text-night-line-strong" />
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <a href={missionHref(card.id)} className={cn(buttonVariants({ variant: isNext ? 'default' : 'outline' }), 'min-h-11 sm:min-h-11')} data-mission={card.id}>
          {stamp ? (
            <>
              <ArrowPathIcon className="size-4" aria-hidden="true" /> Refaire
            </>
          ) : (
            <>
              {isNext ? 'Rouler jusqu’ici' : 'Commencer'} <ArrowRightIcon className="size-4" aria-hidden="true" />
            </>
          )}
          <span className="sr-only">{` : ${card.title}`}</span>
        </a>
        <p className="text-sm tabular-nums text-ink-3 dark:text-snow-3">
          {stamp ? (
            <span className={cn('font-semibold', LEVELS[stamp.level].ink)}>
              {LEVELS[stamp.level].name}, {LEVELS[stamp.level].text}
            </span>
          ) : (
            `${card.minutes} min · ${formatKm(Math.round((village.km - from.km) * 10) / 10)} km · ${climbOf(card.control - 1)} m D+`
          )}
        </p>
      </div>
    </li>
  );
}
