'use client';

import { cn } from '@/app/utils/cn';
import { formatNumber } from '@/app/utils/format';
import { WIND_QUARTERS, compassPoint, type WindQuarter, type WindStretch } from '@/app/features/planner/lib/wind';
import { QUARTER_STYLE } from './wind-style';

const pct = (v: number): string => `${formatNumber(Math.round(v * 100))} %`;

/** The four sides of the wind over the route: one bar, then each share with its name. */
export function WindSplit({ shares }: { shares: Record<WindQuarter, number> }): React.ReactElement {
  const label = WIND_QUARTERS.map((q) => `${QUARTER_STYLE[q].label} ${pct(shares[q])}`).join(', ');
  // Each side starts where the ones before it end (computed up front: no reassignment during render).
  const bars = WIND_QUARTERS.map((q, i) => ({
    q,
    x: WIND_QUARTERS.slice(0, i).reduce((sum, p) => sum + shares[p] * 100, 0),
    w: shares[q] * 100,
  }));
  return (
    <div>
      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-3 w-full" role="img" aria-label={label}>
        {bars.map(({ q, x, w }) =>
          w > 0 ? <rect key={q} x={x} y={0} width={Math.max(0, w - 0.4)} height={4} className={QUARTER_STYLE[q].fill} /> : null
        )}
      </svg>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {WIND_QUARTERS.map((q) => (
          <div key={q}>
            <dt className="flex items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              <span aria-hidden="true" className={cn('inline-block size-2.5 shrink-0 rounded-sm', QUARTER_STYLE[q].swatch)} />
              {QUARTER_STYLE[q].label}
            </dt>
            <dd className="font-semiwide text-lg font-bold tabular-nums text-ink dark:text-snow">{pct(shares[q])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * The wind over the map: an arrow blowing the way the wind goes, its speed and where it comes from,
 * and the key of the four colours. Sits in a corner, out of the way of the map controls.
 */
export function WindCompass({
  from,
  kmh,
  gust,
  className,
}: {
  from: number;
  kmh: number;
  gust?: number | null;
  className?: string;
}): React.ReactElement {
  return (
    <div
      className={cn(
        'pointer-events-none flex items-center gap-3 rounded-md border border-line border-l-4 border-l-ink bg-paper/95 px-3 py-2 dark:border-night-line dark:border-l-snow dark:bg-night-2/95',
        className
      )}
    >
      <svg viewBox="-20 -20 40 40" className="size-11 shrink-0" aria-hidden="true">
        <circle r="18" fill="none" strokeWidth="1.5" className="stroke-line dark:stroke-night-line" />
        <text y="-10.5" textAnchor="middle" fontSize="7" fontWeight="700" className="fill-ink-3 dark:fill-snow-3">
          N
        </text>
        {/* The arrow points where the wind blows to. */}
        <g transform={`rotate(${(from + 180) % 360})`}>
          <path d="M0,-15 L6,-3 L2,-3 L2,13 L-2,13 L-2,-3 L-6,-3 Z" className="fill-ink dark:fill-snow" />
        </g>
      </svg>
      <div className="text-xs leading-tight text-ink-2 dark:text-snow-2">
        <p className="font-semiwide text-base font-bold tabular-nums text-ink dark:text-snow">
          {formatNumber(Math.round(kmh))}&nbsp;km/h <span className="text-ink-3 dark:text-snow-3">du {compassPoint(from)}</span>
        </p>
        {gust ? <p className="tabular-nums">rafales {formatNumber(Math.round(gust))}&nbsp;km/h</p> : null}
        <p className="mt-1 flex flex-wrap gap-x-2 font-narrow">
          {WIND_QUARTERS.map((q) => (
            <span key={q} className="inline-flex items-center gap-1">
              <span aria-hidden="true" className={cn('inline-block h-1 w-3', QUARTER_STYLE[q].swatch)} />
              {QUARTER_STYLE[q].short}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

/* Same frame as ElevationProfile's SVG, so the strip lines up under the chart's plot area. */
const SVG_WIDTH = 720;
const PAD_LEFT = 44;
const PAD_RIGHT = 14;

/** The side of the wind kilometre by kilometre, as a strip aligned under the elevation profile. */
export function WindStrip({ stretches, totalM }: { stretches: WindStretch[]; totalM: number }): React.ReactElement | null {
  if (!stretches.length || !(totalM > 0)) return null;
  const plot = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
  const xOf = (m: number): number => PAD_LEFT + (Math.min(m, totalM) / totalM) * plot;
  return (
    <svg viewBox={`0 0 ${SVG_WIDTH} 14`} preserveAspectRatio="none" className="h-3.5 w-full" role="img" aria-label="Vent le long du parcours">
      {stretches.map((s, i) => (
        <rect
          key={i}
          x={xOf(s.fromM)}
          y={2}
          width={Math.max(0.5, xOf(s.toM) - xOf(s.fromM))}
          height={10}
          className={QUARTER_STYLE[s.quarter].fill}
        />
      ))}
    </svg>
  );
}
