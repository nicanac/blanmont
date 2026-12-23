import React from 'react';
import Link from 'next/link';
import { cn } from '@/app/utils/cn';
import { formatRideDay } from '@/app/utils/format';
import { adminEyebrowClass } from '../../components/admin-ui';
import { SEASON_TICK_TEXT, type SeasonMonthColumn, type SeasonTickState } from './events-season';

/**
 * The season on one sheet (/admin/events): twelve months, one tick per ride. A solid green tick
 * has its trace, an open amber one is a ride to come still waiting for its GPX (« GPX à lier »),
 * a grey hairline is a past ride without one. Each tick opens the ride's editor.
 * Shapes differ as well as inks, and every tick is named in words. Server-safe.
 */
const TICK: Record<SeasonTickState, string> = {
  linked: 'h-5 w-1.5 bg-vert dark:bg-vert-vif',
  'to-link': 'h-5 w-1.5 border border-ambre bg-ambre/25 dark:bg-ambre/20',
  past: 'h-3 w-px bg-ink-3 dark:bg-snow-3',
};

export default function EventsSeasonGrid({
  months,
  currentMonth,
}: {
  months: SeasonMonthColumn[];
  /** Month (1–12) of today, framed in ink; 0 when the grid shows another year. */
  currentMonth: number;
}): React.ReactElement {
  return (
    <div className="space-y-3">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3 dark:text-snow-3"
        aria-label="Légende"
      >
        {(['linked', 'to-link', 'past'] as const).map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('inline-block rounded-xs', TICK[s])} />
            {s === 'linked' ? 'Trace liée' : s === 'to-link' ? 'GPX à lier' : 'Passée sans trace'}
          </li>
        ))}
      </ul>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {months.map((m) => (
          <li
            key={m.month}
            aria-current={m.month === currentMonth ? 'date' : undefined}
            className={cn(
              'min-h-20 rounded-sm border bg-paper p-2 dark:bg-night-2',
              m.month === currentMonth
                ? 'border-ink dark:border-snow-2'
                : 'border-line dark:border-night-line'
            )}
          >
            <p className="flex items-baseline justify-between gap-2">
              <span className={adminEyebrowClass}>{m.label}</span>
              <span className="font-narrow text-xs font-bold tabular-nums text-ink-2 dark:text-snow-2">
                {m.ticks.length > 0 ? m.ticks.length : ''}
              </span>
            </p>
            {m.ticks.length === 0 ? (
              <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">—</p>
            ) : (
              <ul className="-ml-1 mt-2 flex flex-wrap items-end gap-y-0.5">
                {m.ticks.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/admin/events/${t.id}/edit`}
                      aria-label={`${formatRideDay(t.isoDate)}, ${t.location} : ${SEASON_TICK_TEXT[t.state]}`}
                      title={`${t.day} · ${t.location}`}
                      className="flex size-6 items-end justify-center rounded-xs hover:bg-paper-2 dark:hover:bg-night-3"
                    >
                      <span aria-hidden="true" className={cn('block rounded-xs', TICK[t.state])} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {m.toLink > 0 && (
              <p className="mt-1.5 font-narrow text-legend font-bold uppercase tracking-wider tabular-nums text-ambre-ink dark:text-ambre">
                {m.toLink} GPX à lier
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
