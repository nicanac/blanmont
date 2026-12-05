import React from 'react';
import { cn } from '@/app/utils/cn';

/** A season measure against the same period of the previous season. */
export interface SeasonDelta {
  current: number;
  previous: number;
  /** Whole-number % change, null when the previous season has nothing to compare with. */
  percent: number | null;
}

/**
 * "▲ +12 % vs 2025": the arrow carries the direction, never colour alone.
 * Server-safe (no hooks), part of the sheet's mini-chart kit.
 */
export function DeltaChip({ delta, previousYear }: { delta: SeasonDelta; previousYear: number }): React.ReactElement | null {
  if (delta.percent === null) return null;
  const up = delta.percent > 0;
  const flat = delta.percent === 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-narrow text-xs font-bold tabular-nums',
        flat ? 'text-ink-3 dark:text-snow-3' : up ? 'text-vert-strong dark:text-vert-vif' : 'text-brand-strong dark:text-brand-soft'
      )}
      title={`Même période en ${previousYear} : ${delta.previous.toLocaleString('fr-BE')}`}
    >
      <span aria-hidden="true">{flat ? '=' : up ? '▲' : '▼'}</span>
      {up ? '+' : ''}
      {delta.percent}&nbsp;% <span className="font-normal text-ink-3 dark:text-snow-3">vs {previousYear}</span>
    </span>
  );
}
