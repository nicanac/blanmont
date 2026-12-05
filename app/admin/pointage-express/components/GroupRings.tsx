import React from 'react';
import type { CyclingGroup } from '@/app/constants/cycling';
import { cn } from '@/app/utils/cn';
import type { DepartureCount } from '../lib/pointage-express';

/**
 * Each group's road ink, as in the legend swatches (RoadSwatch): A the red main road, B and BC
 * the amber roads, C the local road; VTT and Gravel are tracks, so their ring track is dashed.
 */
const RING_INK: Record<CyclingGroup, { arc: string; track?: 'dashed' }> = {
  A: { arc: 'stroke-brand-vif' },
  B: { arc: 'stroke-ambre' },
  BC: { arc: 'stroke-ambre-ink dark:stroke-ambre' },
  C: { arc: 'stroke-ink dark:stroke-snow' },
  VTT: { arc: 'stroke-ink-2 dark:stroke-snow-2', track: 'dashed' },
  Gravel: { arc: 'stroke-bistre-ink dark:stroke-bistre', track: 'dashed' },
};

// r = 100 / 2π: the circle's length is 100, so the arc's dash reads as a percentage.
const R = 15.9155;

/** One group's departure ring: the arc fills with the riders checked in against those expected. */
function GroupRing({
  group,
  label,
  present,
  expected,
}: DepartureCount & { group: CyclingGroup; label: string }): React.ReactElement {
  const pct = expected > 0 ? Math.min(100, (present / expected) * 100) : 0;
  const ink = RING_INK[group];
  const complete = expected > 0 && present >= expected;
  return (
    <li className="flex flex-col items-center gap-1">
      <svg
        viewBox="0 0 36 36"
        className="h-11 w-11"
        role="img"
        aria-label={`${label} : ${present} pointé${present > 1 ? 's' : ''} sur ${expected} attendu${expected > 1 ? 's' : ''}`}
      >
        <circle
          cx={18}
          cy={18}
          r={R}
          fill="none"
          strokeWidth={3}
          strokeDasharray={ink.track === 'dashed' ? '2 1.5' : undefined}
          className="stroke-line dark:stroke-night-line"
        />
        {pct > 0 && (
          <circle
            cx={18}
            cy={18}
            r={R}
            fill="none"
            strokeWidth={3.5}
            strokeDasharray={`${pct} ${100 - pct}`}
            strokeDashoffset={25}
            strokeLinecap="butt"
            className={ink.arc}
          />
        )}
        <text
          x={18}
          y={18}
          textAnchor="middle"
          dominantBaseline="central"
          className={cn(
            'font-narrow text-legend font-bold tabular-nums',
            complete ? 'fill-vert-strong dark:fill-vert-vif' : 'fill-ink dark:fill-snow'
          )}
        >
          {present}
        </text>
      </svg>
      <span
        className="font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-2 dark:text-snow-2"
        aria-hidden="true"
      >
        {label}
      </span>
      <span
        className="font-narrow text-legend tabular-nums text-ink-3 dark:text-snow-3"
        aria-hidden="true"
      >
        {present}/{expected}
      </span>
    </li>
  );
}

/** The ride's departure rings, one per group that expects riders (poll answers or ticks). */
export default function GroupRings({
  groups,
  labelOf,
}: {
  groups: Array<DepartureCount & { group: CyclingGroup }>;
  labelOf: (group: CyclingGroup) => string;
}): React.ReactElement | null {
  if (groups.length === 0) return null;
  return (
    <ul aria-label="Départs par groupe" className="flex flex-wrap items-start gap-x-4 gap-y-2">
      {groups.map((g) => (
        <GroupRing key={g.group} {...g} label={labelOf(g.group)} />
      ))}
    </ul>
  );
}
