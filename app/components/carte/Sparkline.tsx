import React from 'react';
import { cn } from '@/app/utils/cn';

/**
 * A run of values as one line, inked from `currentColor`; the last value is dotted.
 * `max` puts several sparklines on one scale (rows of a table); by default each line
 * fills its own height. Server-safe, part of the sheet's mini-chart kit.
 */
export function Sparkline({
  values,
  label,
  max,
  className,
}: {
  values: ReadonlyArray<number>;
  /** Full reading for screen readers (the line itself is decorative). */
  label: string;
  max?: number;
  className?: string;
}): React.ReactElement | null {
  if (values.length < 2) return null;
  const top = Math.max(max ?? 0, ...values, 1);
  const step = 100 / (values.length - 1);
  const y = (v: number): number => 22 - (v / top) * 20;
  const points = values.map((v, i) => `${(i * step).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  return (
    <svg viewBox="-2 0 104 24" preserveAspectRatio="none" role="img" aria-label={label} className={cn('h-6 w-28 overflow-visible', className)}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={100} cy={y(values[values.length - 1])} r={2.5} fill="currentColor" />
    </svg>
  );
}
