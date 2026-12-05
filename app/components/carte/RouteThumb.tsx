import React from 'react';
import { polylineToShape } from '@/app/features/traces/lib/route-shape';
import { cn } from '@/app/utils/cn';

/**
 * A route drawn from its encoded polyline as SVG, no map tiles: the course in one spot ink,
 * the departure as the sheet's geodetic triangle and, on a one-way route, the finish as a
 * red dot. Small enough for a table row, a drawer or a poll card. Server-safe, part of the kit.
 * Returns null when the polyline cannot be drawn, so callers keep their own fallback.
 */
const INKS = {
  hydro: 'text-hydro dark:text-hydro-soft',
  brand: 'text-brand-vif',
  ink: 'text-ink dark:text-snow',
} as const;

export function RouteThumb({
  polyline,
  name,
  ink = 'hydro',
  width = 400,
  height = 300,
  className,
  decorative = false,
}: {
  polyline: string | null | undefined;
  /** Route name for the accessible label ("Tracé de …"). */
  name: string;
  ink?: keyof typeof INKS;
  width?: number;
  height?: number;
  className?: string;
  /** Hide from screen readers when the name is printed right next to it. */
  decorative?: boolean;
}): React.ReactElement | null {
  const shape = polyline ? polylineToShape(polyline, width, height, Math.round(Math.min(width, height) * 0.08)) : null;
  if (!shape) return null;
  const t = Math.max(4.5, Math.min(width, height) * 0.023);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn('block', className)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : `Tracé de ${name}`}
      aria-hidden={decorative ? true : undefined}
    >
      <path
        d={shape.d}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className={INKS[ink]}
      />
      {/* Departure: the geodetic point of the sheet. */}
      <path
        d={`M${shape.start.x} ${shape.start.y - t}L${shape.start.x + t * 0.93} ${shape.start.y + t * 0.64}L${shape.start.x - t * 0.93} ${shape.start.y + t * 0.64}Z`}
        className="fill-paper stroke-ink dark:fill-night dark:stroke-snow"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {!shape.loop && (
        <circle
          cx={shape.end.x}
          cy={shape.end.y}
          r={t * 0.6}
          className="fill-brand stroke-paper dark:stroke-night"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
