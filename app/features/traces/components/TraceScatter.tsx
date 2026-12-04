'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { buttonVariants } from '@/app/components/ui/Button';
import { formatKm, formatMeters, formatNumber } from '@/app/utils/format';
import { formatShortDate } from '@/app/utils/date';
import { cn } from '@/app/utils/cn';
import type { CatalogueEntry } from '../lib/catalogue';
import { niceTicks, recencyBand, RECENCY_BANDS, type RecencyBand } from '../lib/route-charts';
import SwatchLegend from './SwatchLegend';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

/** Climb ratios drawn as guides: below 10 m/km the route rolls, above 15 m/km it climbs. */
const RATIO_GUIDES = [10, 15] as const;

interface Point {
  entry: CatalogueEntry;
  distance: number;
  elevation: number;
  band: RecencyBand;
  x: number;
  y: number;
}

function pct(value: number, max: number): number {
  return max > 0 ? (value / max) * 100 : 0;
}

/**
 * The « Nuage » view of /traces: every filtered route placed by distance (x) and climb (y),
 * coloured by how recently the club rode it, with 10 and 15 m/km guides. Each point is a link
 * to its route sheet; hovering or focusing one reads it out under the chart.
 */
export default function TraceScatter({ entries }: { entries: CatalogueEntry[] }): React.ReactElement {
  const [now] = useState(() => Date.now());
  const [activeId, setActiveId] = useState<string | null>(null);

  const { points, xTicks, yTicks, xMax, yMax, missing } = useMemo(() => {
    const placed = entries.filter(
      (e): e is CatalogueEntry & { distance: number; elevation: number } =>
        e.distance !== null && e.elevation !== null
    );
    const xs = niceTicks(Math.max(10, ...placed.map((e) => e.distance)));
    const ys = niceTicks(Math.max(100, ...placed.map((e) => e.elevation)));
    const xTop = xs[xs.length - 1];
    const yTop = ys[ys.length - 1];
    const list: Point[] = placed
      // Tab order follows the x axis.
      .sort((a, b) => a.distance - b.distance || a.elevation - b.elevation)
      .map((entry) => ({
        entry,
        distance: entry.distance,
        elevation: entry.elevation,
        band: recencyBand(entry.riddenAt, now),
        x: pct(entry.distance, xTop),
        y: pct(entry.elevation, yTop),
      }));
    return { points: list, xTicks: xs, yTicks: ys, xMax: xTop, yMax: yTop, missing: entries.length - placed.length };
  }, [entries, now]);

  const guides = useMemo(
    () =>
      RATIO_GUIDES.map((ratio) => {
        // The guide y = ratio·x leaves the plot on its right edge or its top edge.
        const endX = Math.min(xMax, yMax / ratio);
        return { ratio, x: pct(endX, xMax), y: pct(endX * ratio, yMax) };
      }),
    [xMax, yMax]
  );

  const active = points.find((p) => p.entry.trace.id === activeId) ?? null;
  const bandCounts = useMemo(() => {
    const counts: Record<RecencyBand, number> = { recent: 0, annee: 0, ancien: 0, inconnu: 0 };
    for (const p of points) counts[p.band]++;
    return counts;
  }, [points]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <SwatchLegend
          title="Dernière sortie"
          items={RECENCY_BANDS.filter((b) => bandCounts[b.id] > 0).map((b) => ({
            id: b.id,
            label: b.label,
            swatch: b.swatch,
            count: bandCounts[b.id],
          }))}
        />
        {missing > 0 && (
          <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
            {missing} parcours sans distance ou dénivelé ne figure{missing > 1 ? 'nt' : ''} pas
          </span>
        )}
      </div>

      <figure className="rounded-md border border-line bg-white p-4 pb-3 sm:p-6 sm:pb-4 dark:border-night-line dark:bg-night-2">
        <figcaption className="sr-only">
          Nuage des parcours : distance en kilomètres en abscisse, dénivelé positif en mètres en ordonnée.
        </figcaption>
        <div className="flex gap-2">
          {/* y axis label + ticks */}
          <div className="relative h-[340px] w-11 shrink-0 sm:h-[440px]" aria-hidden="true">
            {yTicks.map((t) => (
              <span
                key={t}
                style={{ '--y': `${100 - pct(t, yMax)}%` } as CSSVars}
                className="absolute right-0 top-(--y) -translate-y-1/2 font-narrow text-legend tabular-nums text-ink-3 dark:text-snow-3"
              >
                {formatNumber(t)}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative h-[340px] sm:h-[440px]">
              {/* grid */}
              {yTicks.map((t) => (
                <span
                  key={`gy-${t}`}
                  aria-hidden="true"
                  style={{ '--y': `${100 - pct(t, yMax)}%` } as CSSVars}
                  className={cn(
                    'absolute inset-x-0 top-(--y) h-px',
                    t === 0 ? 'bg-ink dark:bg-snow-3' : 'bg-line dark:bg-night-line'
                  )}
                />
              ))}
              {xTicks.map((t) => (
                <span
                  key={`gx-${t}`}
                  aria-hidden="true"
                  style={{ '--x': `${pct(t, xMax)}%` } as CSSVars}
                  className={cn(
                    'absolute inset-y-0 left-(--x) w-px',
                    t === 0 ? 'bg-ink dark:bg-snow-3' : 'bg-line/70 dark:bg-night-line/70'
                  )}
                />
              ))}

              {/* m/km guides */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 size-full overflow-visible text-bistre dark:text-bistre-soft"
                aria-hidden="true"
                focusable="false"
              >
                {guides.map((g) => (
                  <line
                    key={g.ratio}
                    x1={0}
                    y1={100}
                    x2={g.x}
                    y2={100 - g.y}
                    stroke="currentColor"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              {guides.map((g) => (
                <span
                  key={`gl-${g.ratio}`}
                  aria-hidden="true"
                  style={{ '--x': `${g.x}%`, '--y': `${100 - g.y}%` } as CSSVars}
                  className="pointer-events-none absolute left-(--x) top-(--y) -translate-x-full translate-y-1 whitespace-nowrap pr-1 font-narrow text-legend font-bold tabular-nums text-bistre-ink dark:text-bistre-soft"
                >
                  {g.ratio} m/km
                </span>
              ))}

              {/* points */}
              <ul aria-label="Parcours placés sur le nuage">
                {points.map((p) => {
                  const isActive = p.entry.trace.id === activeId;
                  const swatch = RECENCY_BANDS.find((b) => b.id === p.band)?.swatch;
                  return (
                    <li key={p.entry.trace.id}>
                      <Link
                        href={`/traces/${p.entry.trace.id}`}
                        prefetch={false}
                        onMouseEnter={() => setActiveId(p.entry.trace.id)}
                        onFocus={() => setActiveId(p.entry.trace.id)}
                        aria-label={`${p.entry.name} : ${formatKm(p.distance)} km, ${formatMeters(p.elevation)} m D+`}
                        style={{ '--x': `${p.x}%`, '--y': `${100 - p.y}%` } as CSSVars}
                        className={cn(
                          'group absolute left-(--x) top-(--y) flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full',
                          'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand',
                          isActive ? 'z-20' : 'z-10 hover:z-20'
                        )}
                      >
                        <span
                          className={cn(
                            'block rounded-full border border-white transition-transform duration-150 dark:border-night-2',
                            swatch,
                            isActive ? 'size-4 ring-2 ring-ink dark:ring-snow' : 'size-3 opacity-90 group-hover:scale-125'
                          )}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* x ticks */}
            <div className="relative mt-1.5 h-4" aria-hidden="true">
              {xTicks.map((t, i) => (
                <span
                  key={t}
                  style={{ '--x': `${pct(t, xMax)}%` } as CSSVars}
                  className={cn(
                    'absolute left-(--x) top-0 font-narrow text-legend tabular-nums text-ink-3 dark:text-snow-3',
                    i === 0 ? '' : i === xTicks.length - 1 ? '-translate-x-full' : '-translate-x-1/2'
                  )}
                >
                  {formatNumber(t)}
                </span>
              ))}
            </div>
            <div className="mt-1 flex justify-between font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3" aria-hidden="true">
              <span>↑ Dénivelé (m D+)</span>
              <span>Distance (km) →</span>
            </div>
          </div>
        </div>
      </figure>

      <div
        aria-live="polite"
        className="flex min-h-[4.5rem] flex-col justify-between gap-4 rounded-md border border-line bg-white p-4 sm:flex-row sm:items-center dark:border-night-line dark:bg-night-2"
      >
        {active ? (
          <>
            <div className="min-w-0 space-y-1">
              <h3 className="truncate font-semiwide text-base font-extrabold text-ink dark:text-snow">{active.entry.name}</h3>
              <p className="text-sm tabular-nums text-ink-3 dark:text-snow-3">
                {[
                  `${formatKm(active.distance)} km`,
                  `${formatMeters(active.elevation)} m D+`,
                  active.distance > 0 && `${formatNumber(active.elevation / active.distance, 1)} m/km`,
                  active.entry.trace.lastDone
                    ? `roulé le ${formatShortDate(active.entry.trace.lastDone)}`
                    : 'dernière sortie inconnue',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <Link
              href={`/traces/${active.entry.trace.id}`}
              className={cn(buttonVariants({ variant: 'default', size: 'sm' }), 'shrink-0')}
            >
              Ouvrir la fiche
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </>
        ) : (
          <p className="text-sm text-ink-3 dark:text-snow-3">
            Survolez ou parcourez les points au clavier pour lire un parcours ; cliquez pour ouvrir sa fiche.
          </p>
        )}
      </div>
    </div>
  );
}
