'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { adminBandClass } from '@/app/admin/components/admin-ui';
import { buttonVariants } from '@/app/components/ui/Button';
import { committeeHref } from '@/app/lib/brevet/paths';
import type { Stamp as StampData } from '@/app/lib/brevet/progress';
import { PETALS, placeOf, type CommitteeCard, type Petal } from '@/app/lib/comite/catalogue';
import { cn } from '@/app/utils/cn';
import { frenchTypography } from '@/app/utils/format';
import { useHubProgress } from '../HubProgress';
import { Landmark, LEVELS, Stamp } from '../Stamp';
import { PETAL_FILL } from './CloverMap';
import { markOf } from './marks';
import { PetalMap } from './PetalMap';

/** The mission at the reading line: the last one whose middle is above it. `null` at the top of the page. */
export function missionAtLine(middles: readonly { id: string; y: number }[], line: number): string | null {
  return middles.filter(({ y }) => y <= line).at(-1)?.id ?? null;
}

/** The logbook of the committee: a petal per office, a stage per page of the back office, and the map that follows. */
export function CommitteeLogbook({ cards }: { cards: readonly CommitteeCard[] }): React.ReactElement {
  const { progress } = useHubProgress();
  const holder = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState<string | null>(null);
  const next = cards.find((m) => !progress.stamps[m.id]);

  useEffect(() => {
    let frame = 0;
    const read = (): void => {
      frame = 0;
      if (!list.current || !holder.current) return;
      const middles = [...list.current.querySelectorAll<HTMLElement>('[data-stage-of]')].map((row) => {
        const { top, height } = row.getBoundingClientRect();
        return { id: row.dataset.stageOf as string, y: top + height / 2 };
      });
      // Beside the list the whole height is read; under the map (phone), only what is below it.
      const from = window.innerWidth >= 1024 ? 64 : holder.current.getBoundingClientRect().bottom;
      const line = from + (window.innerHeight - from) * 0.45;
      setHere(window.scrollY < 80 ? null : missionAtLine(middles, line));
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

  const stamped = new Set(Object.keys(progress.stamps));
  const mine = PETALS.filter((p) => cards.some((m) => m.petal === p.id));
  const others = PETALS.filter((p) => !mine.includes(p));
  return (
    <section aria-labelledby="carnet-comite" className={cn(adminBandClass, 'lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]')}>
      <div ref={holder} className="sticky top-16 z-20 self-start max-lg:border-b max-lg:border-line max-lg:dark:border-night-line">
        <PetalMap cards={cards} stamped={stamped} here={here} className="h-[36svh] lg:h-[calc(100svh-4rem)] lg:max-h-[52rem]" />
      </div>
      <div ref={list} className="min-w-0 px-4 pb-8 pt-6 sm:px-6 lg:border-l lg:border-line lg:px-8 lg:dark:border-night-line">
        <h2 id="carnet-comite" className="font-semiwide text-xl font-extrabold leading-tight sm:text-2xl">
          Un pétale par fonction du club
        </h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-ink-2 sm:text-base dark:text-snow-2">
          À chaque village, une page de l’administration. Vous la prenez en main vous-même : les vrais écrans, les vrais boutons, et un club inventé derrière. Rien n’arrive au vrai club.
        </p>
        {mine.map((p) => (
          <PetalPages key={p.id} petal={p} cards={cards.filter((m) => m.petal === p.id)} stamps={progress.stamps} next={next?.id} here={here} />
        ))}
        {others.length > 0 && (
          <p className="mt-8 border-t border-line pt-4 text-sm leading-relaxed text-ink-3 dark:border-night-line dark:text-snow-3">
            Au crayon sur la carte : {others.map((p) => p.title.toLowerCase()).join(', ')}. Ces pages ne sont pas ouvertes à votre rôle.
          </p>
        )}
      </div>
    </section>
  );
}

function PetalPages({ petal, cards, stamps, next, here }: { petal: Petal; cards: CommitteeCard[]; stamps: Record<string, StampData>; next?: string; here: string | null }): React.ReactElement {
  const done = cards.filter((m) => stamps[m.id]).length;
  return (
    <div id={`petale-${petal.id}`} className="scroll-mt-[calc(36svh+5rem)] pt-9 lg:scroll-mt-20">
      <div className={cn('h-1.5', PETAL_FILL[petal.id])} aria-hidden="true" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 pt-3">
        <h3 className="font-wide text-lg font-extrabold uppercase leading-tight tracking-tight">{petal.title}</h3>
        <p className="font-narrow text-sm font-semibold tabular-nums text-ink-3 dark:text-snow-3">
          {petal.office} · {done} sur {cards.length}
        </p>
      </div>
      <p className="mt-1 max-w-[56ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">{frenchTypography(petal.text)}</p>
      <ol className="mt-4 border-t border-ink dark:border-snow-3">
        {cards.map((m) => (
          <Page key={m.id} card={m} stamp={stamps[m.id]} isNext={m.id === next} here={m.id === here} />
        ))}
      </ol>
    </div>
  );
}

function Page({ card, stamp, isNext, here }: { card: CommitteeCard; stamp?: StampData; isNext: boolean; here: boolean }): React.ReactElement {
  const village = placeOf(card);
  const mark = markOf(card);
  return (
    <li id={`etape-${card.id}`} data-stage-of={card.id} className="grid scroll-mt-[calc(36svh+5rem)] grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 border-b border-line py-5 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-x-6 lg:scroll-mt-24 dark:border-night-line">
      <div
        className={cn(
          'relative flex aspect-square items-center justify-center self-start border bg-white dark:bg-night-2',
          stamp ? 'border-line-strong dark:border-night-line-strong' : 'border-dashed border-line-strong dark:border-night-line-strong'
        )}
      >
        {stamp ? (
          <Stamp control={card.control} post={village} mark={mark} level={stamp.level} date={stamp.doneAt} className="absolute -inset-1 size-[calc(100%+0.5rem)]" />
        ) : (
          <Landmark control={card.control} mark={mark} className={cn('size-1/2 transition-colors duration-300', here ? 'text-brand dark:text-brand-soft' : 'text-line-strong dark:text-snow-3')} />
        )}
      </div>
      <div className="min-w-0">
        <h4 className="font-semiwide text-base font-extrabold leading-tight text-balance sm:text-lg">{card.title}</h4>
        <p className="mt-1 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{frenchTypography(card.promise)}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <a href={committeeHref(card.id)} className={cn(buttonVariants({ variant: isNext ? 'default' : 'outline', size: 'sm' }), 'min-h-11')} data-mission={card.id}>
            {stamp ? 'Refaire' : isNext ? 'Rouler jusqu’ici' : 'Commencer'}
            {stamp ? <ArrowPathIcon className="size-4" aria-hidden="true" /> : <ArrowRightIcon className="size-4" aria-hidden="true" />}
            <span className="sr-only">{` : ${card.title}`}</span>
          </a>
          <p className="font-narrow text-sm font-semibold tabular-nums text-ink-3 dark:text-snow-3">
            {stamp ? (
              <span className={LEVELS[stamp.level].ink}>
                {LEVELS[stamp.level].name}, {LEVELS[stamp.level].text}
              </span>
            ) : (
              `${village.name} · ${card.minutes} min`
            )}
          </p>
        </div>
      </div>
    </li>
  );
}
