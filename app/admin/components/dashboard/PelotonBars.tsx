import React from 'react';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { offeredPollSlots } from '@/app/lib/poll-slots';
import { cn } from '@/app/utils/cn';
import type { PaceGroupCode } from '@/app/constants/cycling';
import type { PollSlot } from '@/app/types';

/**
 * The QG's weekend peloton, drawn in the sheet's road classes: one bar per group in its
 * road colour (A the red main road, B amber, BC the amber-cased link, C the cased local
 * road, VTT woodland green, Gravel bistre), and the poll's slots as a ruled strip.
 * Bars are SVG (widths are attributes) and aria-hidden: every count is printed beside them.
 */

/** Fill (and casing, for the cased roads) of each group's bar, with its night pair. */
export const GROUP_ROAD_BAR: Record<PaceGroupCode, string> = {
  A: 'fill-brand-vif',
  B: 'fill-ambre',
  BC: 'fill-paper stroke-ambre-ink dark:fill-night dark:stroke-ambre',
  C: 'fill-paper stroke-ink dark:fill-night dark:stroke-snow-2',
  VTT: 'fill-vert dark:fill-vert-vif',
  Gravel: 'fill-bistre',
};

const CASED: ReadonlySet<PaceGroupCode> = new Set<PaceGroupCode>(['BC', 'C']);

/** Width of a bar in percent of the largest group (0 when nobody rides). */
export function barPercent(count: number, max: number): number {
  if (max <= 0 || count <= 0) return 0;
  return Math.max(2, Math.round((Math.min(count, max) / max) * 100));
}

function RoadBar({ group, percent }: { group: PaceGroupCode; percent: number }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className="block h-2.5 w-full"
    >
      <rect x={0} y={0} width={100} height={6} className="fill-paper-2 dark:fill-night-3" />
      {percent > 0 && (
        <rect
          x={CASED.has(group) ? 0.5 : 0}
          y={CASED.has(group) ? 0.5 : 0}
          width={CASED.has(group) ? Math.max(0, percent - 1) : percent}
          height={CASED.has(group) ? 5 : 6}
          strokeWidth={CASED.has(group) ? 1.5 : 0}
          vectorEffect="non-scaling-stroke"
          data-bar={group}
          className={GROUP_ROAD_BAR[group]}
        />
      )}
    </svg>
  );
}

export interface GroupBarRow {
  code: PaceGroupCode;
  name: React.ReactNode;
  pace: string;
  count: number;
}

/** Group rows: swatch, name, pace (wide screens), bar and count. The bar shows on phones too. */
export function GroupRoadBars({ rows }: { rows: ReadonlyArray<GroupBarRow> }): React.ReactElement {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="divide-y divide-line dark:divide-night-line border-t border-b border-line dark:border-night-line">
      {rows.map((row) => (
        <li
          key={row.code}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_9rem_5.5rem_1fr_3rem] items-center gap-x-3 gap-y-1.5 py-2.5"
        >
          <RoadSwatch group={row.code} />
          <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow truncate">
            {row.name}
          </span>
          <span className="hidden sm:inline font-narrow text-xs text-ink-3 dark:text-snow-3 tabular-nums">
            {row.pace}
          </span>
          {/* Phones: the bar takes its own line under the name; wider sheets: its column. */}
          <span className="order-last col-span-3 sm:order-none sm:col-span-1">
            <RoadBar group={row.code} percent={barPercent(row.count, max)} />
          </span>
          <span className="text-right font-narrow text-base font-extrabold tabular-nums text-ink dark:text-snow">
            {row.count}
          </span>
        </li>
      ))}
    </ul>
  );
}

const SHORT_SLOT: Record<PollSlot, string> = {
  'samedi-matin': 'Sam. matin',
  'samedi-apres-midi': 'Sam. après-midi',
  'dimanche-matin': 'Dim. matin',
};

/**
 * The poll's slots as a ruled strip: each offered slot with its departure, its riders and a
 * tick bar against the riders of the weekend (a rider can choose more than one slot).
 */
export function PollSlotStrip({
  weekendIsoDate,
  counts,
  riders,
  className,
}: {
  weekendIsoDate: string;
  counts: Record<PollSlot, number>;
  riders: number;
  className?: string;
}): React.ReactElement {
  const slots = offeredPollSlots(weekendIsoDate, counts);
  return (
    <ul
      aria-label="Inscrits par créneau"
      className={cn(
        'grid grid-cols-1 divide-y divide-line border border-line sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:divide-x sm:divide-y-0 dark:divide-night-line dark:border-night-line',
        className
      )}
    >
      {slots.map((slot) => {
        const n = counts[slot.id] ?? 0;
        const pct = barPercent(n, Math.max(riders, n));
        return (
          <li key={slot.id} className="flex items-center gap-3 px-3 py-2 sm:block sm:space-y-1.5">
            <span className="min-w-0 flex-1">
              <span className="block font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                <span aria-hidden="true">{SHORT_SLOT[slot.id]}</span>
                <span className="sr-only">{slot.label}</span>
              </span>
              <span className="block font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
                {slot.departure}
              </span>
            </span>
            <span className="flex items-center gap-2 sm:justify-between">
              <svg
                viewBox="0 0 100 4"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
                className="block h-1.5 w-16 sm:w-full"
              >
                <rect x={0} y={0} width={100} height={4} className="fill-line dark:fill-night-line" />
                {pct > 0 && <rect x={0} y={0} width={pct} height={4} className="fill-ink dark:fill-snow-2" />}
              </svg>
              <span className="font-narrow text-base font-extrabold tabular-nums text-ink dark:text-snow">
                {n}
                <span className="sr-only"> cycliste{n > 1 ? 's' : ''}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
