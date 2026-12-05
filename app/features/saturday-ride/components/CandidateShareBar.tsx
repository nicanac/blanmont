import React from 'react';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import type { ChartInk } from '@/app/lib/inks';
import { shareReading } from '../lib/vote-compare';

/**
 * A candidate's share of the ride's votes, under its card: the count and the percent in
 * words, over a scale bar graduated in tenths and inked like the candidate in the ride's bar.
 */
export default function CandidateShareBar({
  name,
  votes,
  total,
  percent,
  ink,
}: {
  name: string;
  votes: number;
  total: number;
  percent: number;
  ink: ChartInk;
}): React.ReactElement {
  const reading = shareReading(votes, total, percent);
  return (
    <div className="space-y-1">
      <p className="flex items-baseline justify-between gap-2 font-narrow text-xs font-bold tabular-nums text-ink-2 dark:text-snow-2">
        <span className="uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">Part des votes</span>
        <span>{total === 0 ? '—' : `${votes} · ${percent} %`}</span>
      </p>
      <ProgressTick
        value={votes}
        max={Math.max(total, 1)}
        ticks={10}
        ink={ink}
        label={`Part des votes pour « ${name} »`}
        valueText={reading}
      />
    </div>
  );
}
