import React from 'react';
import { cn } from '@/app/utils/cn';
import type { PaceGroupCode } from '@/app/constants/cycling';
import { paceLadder, paceOverlaps, paceText, type PaceRung } from '@/app/lib/pace-ladder';

/**
 * The group paces on one km/h axis: each group is a stretch of its own road class
 * (A the red main road, B the amber secondary road, BC the amber-cased link road, C the
 * cased local road, as in RoadSwatch), so a visitor sees where the groups sit and where they
 * overlap. Open ranges ("> 30", "< 25") run dashed to the edge of the axis.
 * Server-rendered SVG: positions are attributes, never inline styles.
 */

/** Casing then centre line, in the inks of RoadSwatch. */
const ROAD: Partial<Record<PaceGroupCode, Array<{ width: number; className: string }>>> = {
  A: [
    { width: 8, className: 'stroke-brand-strong' },
    { width: 5.5, className: 'stroke-brand-vif' },
  ],
  B: [
    { width: 7, className: 'stroke-ambre-ink' },
    { width: 4.5, className: 'stroke-ambre' },
  ],
  BC: [
    { width: 6.5, className: 'stroke-ambre-ink' },
    { width: 4, className: 'stroke-white dark:stroke-night' },
  ],
  C: [
    { width: 6.5, className: 'stroke-ink dark:stroke-snow-2' },
    { width: 4, className: 'stroke-white dark:stroke-night' },
  ],
};

/** km/h of an open end drawn dashed before the edge. */
const OPEN_TAIL = 2;

export function PaceLadder({
  groups,
  label,
  className,
}: {
  groups: ReadonlyArray<{ id: PaceGroupCode; speed: string }>;
  /** Display name of a group (configurable in the admin). */
  label: (id: PaceGroupCode) => string;
  className?: string;
}): React.ReactElement | null {
  const { axis, rungs } = paceLadder(groups.filter((g) => ROAD[g.id]));
  if (rungs.length === 0) return null;
  const span = axis.max - axis.min;
  const x = (kmh: number): number => ((kmh - axis.min) / span) * 100;
  const ticks = Array.from({ length: span / 2 + 1 }, (_, i) => axis.min + i * 2);
  const overlaps = paceOverlaps(rungs);
  const reading = `Allures des groupes, en km/h : ${rungs
    .map((r) => `${label(r.id)} ${paceText(r)}`)
    .join(', ')}`;

  const solidSpan = (r: PaceRung<PaceGroupCode>): [number, number] => [
    r.min == null ? Math.min(r.from + OPEN_TAIL, r.to) : r.from,
    r.max == null ? Math.max(r.to - OPEN_TAIL, r.from) : r.to,
  ];

  return (
    <figure className={cn('neatline bg-white p-5 sm:p-6 dark:bg-night-2', className)}>
      <figcaption className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
        Échelle des allures · km/h
      </figcaption>
      <div role="img" aria-label={reading} className="mt-4 space-y-2.5">
        {rungs.map((r) => {
          const [solidFrom, solidTo] = solidSpan(r);
          const road = ROAD[r.id] ?? [];
          return (
            <div key={r.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3">
              <span className="font-wide text-lg font-extrabold leading-none text-ink dark:text-snow">
                {label(r.id)}
              </span>
              <svg
                viewBox="0 0 100 12"
                preserveAspectRatio="none"
                className="block h-4 w-full overflow-visible"
                aria-hidden="true"
                data-rung={r.id}
              >
                {/* Even-km/h grid, like the sheet's kilometre grid. */}
                {ticks.map((t) => (
                  <line
                    key={t}
                    x1={x(t)}
                    x2={x(t)}
                    y1={0}
                    y2={12}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    className="stroke-line dark:stroke-night-line"
                  />
                ))}
                {road.map((stroke, i) => (
                  <line
                    key={i}
                    x1={x(solidFrom)}
                    x2={x(solidTo)}
                    y1={6}
                    y2={6}
                    strokeWidth={stroke.width}
                    strokeLinecap="butt"
                    vectorEffect="non-scaling-stroke"
                    className={stroke.className}
                  />
                ))}
                {/* Open ends: the road carries on, dashed, to the edge of the axis. */}
                {r.min == null && solidFrom > r.from && (
                  <line
                    x1={x(r.from)}
                    x2={x(solidFrom)}
                    y1={6}
                    y2={6}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    className={road[0]?.className}
                    data-open="low"
                  />
                )}
                {r.max == null && solidTo < r.to && (
                  <line
                    x1={x(solidTo)}
                    x2={x(r.to)}
                    y1={6}
                    y2={6}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    className={road[0]?.className}
                    data-open="high"
                  />
                )}
              </svg>
            </div>
          );
        })}
        {/* Axis: one label per even km/h, each centred on its grid line. */}
        <div aria-hidden="true" className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3">
          <span />
          <div className="flex justify-between border-t border-ink pt-1 font-narrow text-legend font-bold tabular-nums text-ink-3 dark:border-snow-3 dark:text-snow-3">
            {ticks.map((t) => (
              <span key={t} className="flex w-0 justify-center">
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
      {overlaps.length > 0 && (
        <p className="mt-4 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          Zones communes&nbsp;:{' '}
          {overlaps.map((o, i) => (
            <React.Fragment key={`${o.a}-${o.b}`}>
              {i > 0 && ' · '}
              <span className="tabular-nums">
                {label(o.a)} et {label(o.b)} de {o.from} à {o.to}&nbsp;km/h
              </span>
            </React.Fragment>
          ))}
          . On passe d&apos;un groupe à l&apos;autre en douceur, au fil de la saison.
        </p>
      )}
    </figure>
  );
}

export default PaceLadder;
