'use client';

import { useEffect, useRef, type ReactElement } from 'react';
import { cn } from '../utils/cn';
import { ribbonMonthLabel, type RibbonTickState, type SeasonRibbonData } from './season-ribbon';

/** Ink of each tick: spot inks for ridden, rain plan and next ride, a hairline for the rest. */
const TICK_INK: Record<RibbonTickState, string> = {
  done: 'bg-vert',
  rain: 'bg-ambre',
  next: 'bg-brand',
  planned: 'bg-line-strong dark:bg-night-line-strong',
};

/** Month abbreviations that stay distinct (Juin / Juil). */
const MONTH_SHORT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

const LEGEND: { state: RibbonTickState; label: string }[] = [
  { state: 'done', label: 'Roulée' },
  { state: 'rain', label: 'Raccourci prévu' },
  { state: 'next', label: 'Prochaine' },
  { state: 'planned', label: 'À venir' },
];

/**
 * Season ribbon above the calendar toolbar: one button per month of the year, each with one
 * tick per ride. A click shows that month. The ticks are decorative; each button reads its
 * counts in words, and the shown month carries `aria-current`.
 */
export default function SeasonRibbon({
  data,
  currentMonth,
  onJump,
}: {
  data: SeasonRibbonData;
  /** Month shown by the calendar (0 = January), when it is in `data.year`. */
  currentMonth: number | null;
  onJump: (month: number) => void;
}): ReactElement | null {
  const listRef = useRef<HTMLOListElement>(null);
  // On a phone the strip is wider than the screen: bring the shown month into it. The strip scrolls,
  // never the page (scrollIntoView would move both).
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]')?.closest('li');
    if (!list || !current) return;
    list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [currentMonth, data.year]);

  if (data.total === 0) return null;

  return (
    <nav
      aria-label={`Saison ${data.year}`}
      className="space-y-2 rounded-md border border-line bg-white p-3 sm:p-4 dark:border-night-line dark:bg-night-2"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
          Saison <span className="tabular-nums">{data.year}</span>
          <span className="ml-2 font-semibold normal-case tracking-normal tabular-nums">
            {data.done} / {data.total} sorties roulées
          </span>
        </p>
        <ul aria-hidden="true" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3 dark:text-snow-3">
          {LEGEND.map(({ state, label }) => (
            <li key={state} className="inline-flex items-center gap-1.5">
              <span className={cn('inline-block h-3 w-0.5', TICK_INK[state])} />
              {label}
            </li>
          ))}
        </ul>
      </div>

      {/* Phones scroll the months sideways, so every button keeps a 44px target. The list is
          `relative` on purpose: each button holds an absolutely positioned `sr-only` span, and
          without a positioned scroller that span escapes the clip, widens the whole page and, on
          a phone, stretches the layout viewport so the fixed ride sheet lands off screen. */}
      <ol
        ref={listRef}
        className="relative grid auto-cols-[minmax(2.75rem,1fr)] grid-flow-col gap-1 overflow-x-auto [scrollbar-width:thin]"
      >
        {data.months.map((m) => {
          const isCurrent = m.month === currentMonth;
          return (
            <li key={m.month}>
              <button
                type="button"
                onClick={() => onJump(m.month)}
                aria-current={isCurrent ? 'true' : undefined}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer flex-col items-center justify-end gap-1 rounded-sm border-b-2 px-1 pb-1 pt-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand',
                  isCurrent
                    ? 'border-ink bg-paper-2 dark:border-snow dark:bg-night-3'
                    : 'border-transparent hover:bg-paper-2 dark:hover:bg-night-3'
                )}
              >
                <span aria-hidden="true" className="flex h-4 items-end gap-px">
                  {m.ticks.map((t) => (
                    <span
                      key={t.id}
                      data-tick={t.state}
                      className={cn('w-0.5', t.state === 'next' ? 'h-4' : 'h-3', TICK_INK[t.state])}
                    />
                  ))}
                </span>
                {/* The name starts with the visible « Jan », then the full month and its count for
                    screen readers, so voice control users can say what they see (WCAG 2.5.3). */}
                <span
                  className={cn(
                    'font-narrow text-xs uppercase tracking-[0.06em]',
                    isCurrent ? 'font-extrabold text-ink dark:text-snow' : 'font-semibold text-ink-3 dark:text-snow-3'
                  )}
                >
                  {MONTH_SHORT[m.month]}
                </span>
                <span className="sr-only">, {ribbonMonthLabel(m, data.year)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
