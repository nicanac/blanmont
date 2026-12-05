import React from 'react';
import { INK_FILL_CLASS, type ChartInk } from '@/app/lib/inks';
import { cn } from '@/app/utils/cn';

/**
 * Progress drawn like the sheet's scale bar: a hairline track graduated with a tick per
 * step, filled in one spot ink up to `value`. Used for counts against a target (riders
 * checked in, rides toward the annual maximum, days left in a campaign).
 * Server-safe, part of the kit. Exposes a `progressbar` role with its numbers.
 */
export function ProgressTick({
  value,
  max,
  label,
  valueText,
  ticks,
  ink = 'vert',
  className,
}: {
  value: number;
  max: number;
  /** Accessible name ("Pointés"). */
  label: string;
  /** Reading of the value ("12 sur 30 inscrits"); defaults to "value / max". */
  valueText?: string;
  /** Graduations; defaults to one per unit up to 20, else 10 even steps. */
  ticks?: number;
  ink?: ChartInk;
  className?: string;
}): React.ReactElement {
  const top = Math.max(1, max);
  const clamped = Math.min(Math.max(0, value), top);
  const steps = ticks ?? (top <= 20 ? top : 10);
  const fill = (clamped / top) * 100;
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={top}
      aria-valuenow={clamped}
      aria-valuetext={valueText ?? `${clamped} / ${top}`}
      className={cn('block h-2.5 w-full', className)}
    >
      <rect x={0} y={1} width={100} height={4} className={INK_FILL_CLASS['paper-2']} />
      <rect x={0} y={1} width={fill} height={4} className={INK_FILL_CLASS[ink]} />
      {Array.from({ length: Math.max(0, steps - 1) }, (_, i) => {
        const x = ((i + 1) / steps) * 100;
        return (
          <line
            key={i}
            x1={x}
            x2={x}
            y1={0}
            y2={6}
            className="stroke-ink-3 dark:stroke-snow-3"
            strokeOpacity={0.55}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      <rect
        x={0}
        y={1}
        width={100}
        height={4}
        fill="none"
        className="stroke-ink-2 dark:stroke-snow-2"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
