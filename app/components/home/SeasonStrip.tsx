import React from 'react';
import { cn } from '@/app/utils/cn';
import type { SeasonWeek } from './seasonWeeks';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const CELL: Record<SeasonWeek['state'], string> = {
  none: 'bg-line/60 dark:bg-night-line/70',
  done: 'bg-vert dark:bg-vert-vif',
  next: 'bg-brand-vif',
  planned: 'border border-ink-2 dark:border-snow-3',
};

/**
 * The whole season above the timetable: one cell per week, Monday first (vert = ridden,
 * route red = the next ride, outlined = planned), month initials under it and a tick over this week.
 */
export default function SeasonStrip({ year, weeks }: { year: number; weeks: SeasonWeek[] }): React.ReactElement | null {
  if (weeks.length === 0) return null;
  const done = weeks.filter((w) => w.state === 'done').length;
  const ahead = weeks.filter((w) => w.state === 'next' || w.state === 'planned').length;
  const summary = `Saison ${year} : ${done} semaine${done > 1 ? 's' : ''} roulée${done > 1 ? 's' : ''}, ${ahead} à venir`;

  return (
    <figure className="mt-8 sm:mt-10">
      <div role="img" aria-label={summary} className="relative flex h-5 gap-px sm:h-6">
        {weeks.map((w) => (
          <span key={w.monday} className={cn('relative min-w-0 flex-1 rounded-[1px]', CELL[w.state])}>
            {w.current && (
              <span className="absolute -top-2 left-1/2 h-1.5 w-px -translate-x-1/2 bg-ink dark:bg-snow" />
            )}
          </span>
        ))}
      </div>
      {/* Month initials under the week where each month starts. */}
      <div aria-hidden="true" className="mt-1.5 flex h-4 gap-px font-narrow text-legend font-bold uppercase text-ink-3 dark:text-snow-3">
        {weeks.map((w, i) => (
          <span key={w.monday} className="relative min-w-0 flex-1">
            {(i === 0 || weeks[i - 1].month !== w.month) && (
              <span className="absolute left-0 whitespace-nowrap">
                <span className="sm:hidden">{MONTHS[w.month].charAt(0)}</span>
                <span className="hidden sm:inline">{MONTHS[w.month]}</span>
              </span>
            )}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-narrow text-xs text-ink-3 dark:text-snow-3">
        <span className="tabular-nums">{summary}</span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-[1px] bg-vert dark:bg-vert-vif" />
          Roulée
        </span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-[1px] bg-brand-vif" />
          Prochaine
        </span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-[1px] border border-ink-2 dark:border-snow-3" />
          Prévue
        </span>
      </figcaption>
    </figure>
  );
}
