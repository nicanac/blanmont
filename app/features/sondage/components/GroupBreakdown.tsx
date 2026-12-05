import React from 'react';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import type { CyclingGroup } from '@/app/constants/cycling';
import type { WeekendTrace } from '@/app/lib/poll-share';
import { TraceGpxLink } from './WeekendTraces';
import { plural } from './poll-ui';

/**
 * Members per group of the weekend poll, printed in the cartouche legend column under the
 * slot tally: one line per group on a shared grid (swatch, name, share bar, count, GPX link).
 */
export default function GroupBreakdown({
  groupRows,
  groupCounts,
  riders,
  groupTraces,
}: {
  /** One row per group choice of the form (GR2+ and GR2− apart). */
  groupRows: ReadonlyArray<{ key: string; group: CyclingGroup; name: string }>;
  groupCounts: Readonly<Record<string, number>>;
  /** Members riding this weekend (the whole of the share bars). */
  riders: number;
  /** The trace each row links to, if any. */
  groupTraces: Readonly<Record<string, WeekendTrace | null | undefined>>;
}): React.ReactElement {
  return (
    <section aria-labelledby="sondage-groupes" className="space-y-3">
      <h2
        id="sondage-groupes"
        className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
      >
        Membres par groupe de niveau
      </h2>
      <ul className="grid grid-cols-[1.75rem_auto_minmax(2rem,1fr)_auto_auto] items-center gap-x-2.5">
        {groupRows.map(({ key, group, name }) => {
          const count = groupCounts[key];
          const percentage = riders > 0 ? (count / riders) * 100 : 0;
          const trace = groupTraces[key];
          return (
            <li
              key={key}
              className="col-span-full grid min-h-9 grid-cols-subgrid items-center pointer-coarse:min-h-11"
            >
              <RoadSwatch group={group} className="w-7" />
              <span className="font-semiwide text-xs font-extrabold text-ink dark:text-snow">
                {name}
              </span>
              <div className="relative h-1.5 w-full overflow-hidden rounded-xs border border-ink/40 bg-paper-2 dark:border-snow-3/40 dark:bg-night">
                <div
                  className="absolute inset-y-0 left-0 w-(--w) bg-ink transition-[width] duration-500 ease-(--ease-plot) dark:bg-snow-2"
                  style={{ '--w': `${percentage}%` } as React.CSSProperties}
                />
              </div>
              <span className="justify-self-end font-narrow text-xs font-extrabold tabular-nums text-ink dark:text-snow">
                {count}
                <span className="sr-only"> membre{plural(count)}</span>
              </span>
              <span className="justify-self-end">
                {trace && <TraceGpxLink trace={trace} groupName={name} />}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
