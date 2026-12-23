import React from 'react';
import { INK_BG_CLASS, INK_FILL_CLASS, type ChartInk } from '@/app/lib/inks';
import { cn } from '@/app/utils/cn';

/**
 * Shares of one whole as a single segmented bar (statuses, groups, votes), drawn in SVG
 * so widths are attributes, not inline styles. Segments keep their order; a hairline gap
 * separates them so neighbours of close inks stay apart. Server-safe, part of the kit.
 *
 * The bar is one `role="img"` with the full reading ("A : 12 (40 %), …"); the optional
 * legend repeats the counts in words, so colour never carries the meaning alone.
 */
export interface Segment {
  key: string;
  label: string;
  value: number;
  ink: ChartInk;
  /** Optional hatch: a share that is pending or uncertain (drawn at reduced opacity). */
  muted?: boolean;
}

/**
 * Whole-number shares that add up to 100 (largest remainder), for the legend and the label.
 * Equal values always read the same share: when the points left cannot serve all of them, none
 * gets one, and the shares then add up to a little under 100.
 */
export function segmentShares(values: ReadonlyArray<number>): number[] {
  const total = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((acc, v) => acc + v, 0);
  const order = raw.map((v, i) => ({ i, rest: v - floors[i] })).sort((a, b) => b.rest - a.rest);
  const seen = new Set<number>();
  for (const { i } of order) {
    if (left <= 0) break;
    if (seen.has(values[i])) continue;
    seen.add(values[i]);
    const equals = order.filter((o) => values[o.i] === values[i]);
    if (equals.length > left) continue;
    for (const o of equals) floors[o.i] += 1;
    left -= equals.length;
  }
  return floors;
}

export function SegmentBar({
  segments,
  label,
  legend = false,
  className,
  barClassName,
}: {
  segments: ReadonlyArray<Segment>;
  /** What the bar measures, prefixed to the reading ("Votes"). */
  label: string;
  legend?: boolean;
  className?: string;
  barClassName?: string;
}): React.ReactElement {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const shares = segmentShares(segments.map((s) => s.value));
  const reading =
    total > 0
      ? `${label} : ${segments
          .filter((s) => s.value > 0)
          .map((s) => `${s.label} ${s.value} (${shares[segments.indexOf(s)]} %)`)
          .join(', ')}`
      : `${label} : aucun`;

  // Running x position in a 0..100 viewBox; a 0.6 gap between drawn segments.
  const drawn = segments.filter((s) => s.value > 0);
  const gap = drawn.length > 1 ? 0.6 : 0;
  const usable = 100 - gap * (drawn.length - 1);
  let x = 0;

  return (
    <div className={cn('space-y-1.5', className)}>
      <svg
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        role="img"
        aria-label={reading}
        className={cn('block h-2 w-full overflow-hidden rounded-xs', barClassName)}
      >
        <rect x={0} y={0} width={100} height={4} className={INK_FILL_CLASS.line} />
        {total > 0 &&
          drawn.map((s) => {
            const width = (Math.max(0, s.value) / total) * usable;
            const rect = (
              <rect
                key={s.key}
                x={x}
                y={0}
                width={width}
                height={4}
                className={INK_FILL_CLASS[s.ink]}
                fillOpacity={s.muted ? 0.45 : 1}
                data-segment={s.key}
              />
            );
            x += width + gap;
            return rect;
          })}
      </svg>
      {legend && total > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink-2 dark:text-snow-2">
          {segments.map((s, i) =>
            s.value > 0 ? (
              <li key={s.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('size-2 rounded-xs', INK_BG_CLASS[s.ink], s.muted && 'opacity-45')} />
                {s.label}
                <span className="tabular-nums text-ink-3 dark:text-snow-3">
                  {s.value} · {shares[i]}&nbsp;%
                </span>
              </li>
            ) : null
          )}
        </ul>
      )}
    </div>
  );
}
