import React from 'react';
import { polylineToShape } from '@/app/features/traces/lib/route-shape';
import { cn } from '@/app/utils/cn';

/**
 * A route printed as a plate of the sheet: the course in route red with its departure mark,
 * the elevation line in relief bistre under it, and the facts (km, m D+) in tabular figures.
 * Server-safe (no hooks); every ink is a token, so it prints by day and by night.
 */

export interface PlateRoute {
  name?: string;
  distanceKm: number;
  elevationM?: number;
  /** Google encoded polyline (precision 5). */
  polyline: string;
  /** `[distanceKm, elevationM]` samples; empty or absent when the source has no elevation. */
  profile?: [number, number][];
}

const km = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });

/** "112 km · 1 140 m D+", or just the distance when the climb is unknown. */
export function routeFacts(route: Pick<PlateRoute, 'distanceKm' | 'elevationM'>): string {
  const parts: string[] = [];
  if (route.distanceKm > 0) parts.push(`${km.format(route.distanceKm)} km`);
  if (route.elevationM && route.elevationM > 0) parts.push(`${km.format(route.elevationM)} m D+`);
  return parts.join(' · ');
}

const LINE_W = 100;
const LINE_H = 24;

/** SVG path data (line and filled area) of a profile in a 100 × 24 frame, or null under 2 points. */
export function elevationPaths(profile: readonly [number, number][] | undefined): { line: string; area: string } | null {
  if (!profile || profile.length < 2) return null;
  const xs = profile.map(([d]) => d);
  const ys = profile.map(([, e]) => e);
  const minX = Math.min(...xs);
  const spanX = Math.max(...xs) - minX || 1;
  const minY = Math.min(...ys);
  // A flat ride stays a low line instead of filling the frame with 2 m of noise.
  const spanY = Math.max(Math.max(...ys) - minY, 40);
  const pts = profile.map(([d, e]) => {
    const x = ((d - minX) / spanX) * LINE_W;
    const y = LINE_H - 1 - ((e - minY) / spanY) * (LINE_H - 2);
    return `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
  });
  const line = `M${pts.join('L')}`;
  return { line, area: `${line}L${LINE_W} ${LINE_H}L0 ${LINE_H}Z` };
}

/** The elevation line alone: stretches to its box, the stroke keeps its width. */
export function ElevationLine({
  profile,
  className,
}: {
  profile: readonly [number, number][] | undefined;
  className?: string;
}): React.ReactElement | null {
  const paths = elevationPaths(profile);
  if (!paths) return null;
  return (
    <svg
      viewBox={`0 0 ${LINE_W} ${LINE_H}`}
      preserveAspectRatio="none"
      className={cn('block h-8 w-full text-bistre', className)}
      aria-hidden="true"
    >
      <path d={paths.area} className="fill-bistre-soft/25 stroke-none" />
      <path d={paths.line} className="fill-none stroke-current" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function RoutePlate({
  route,
  caption,
  layout = 'stack',
  className,
}: {
  route: PlateRoute;
  /** Line over the facts: the ride's date and place, a group label… */
  caption?: React.ReactNode;
  /** `side`: from `sm`, the course on the left, the facts over the elevation line on the right. */
  layout?: 'stack' | 'side';
  className?: string;
}): React.ReactElement | null {
  const side = layout === 'side';
  const shape = polylineToShape(route.polyline, 320, 200, 14);
  if (!shape) return null;
  const facts = routeFacts(route);
  return (
    <figure
      className={cn(
        'grid gap-2',
        side && 'sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:grid-rows-[1fr_auto] sm:gap-x-5',
        className
      )}
    >
      <svg
        viewBox="0 0 320 200"
        role="img"
        aria-label={`Tracé${route.name ? ` « ${route.name} »` : ''}${facts ? `, ${facts}` : ''}`}
        className={cn(
          'aspect-[8/5] w-full rounded-sm border border-line bg-paper-2 dark:border-night-line dark:bg-night',
          side && 'sm:row-span-2'
        )}
      >
        <path
          d={shape.d}
          className="fill-none stroke-brand-vif"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Departure: a filled mark; a one-way route also gets its finish as a ring. */}
        <circle cx={shape.start.x} cy={shape.start.y} r={4.5} className="fill-ink stroke-paper dark:fill-snow dark:stroke-night" strokeWidth={1.5} />
        {!shape.loop && (
          <circle cx={shape.end.x} cy={shape.end.y} r={4} className="fill-paper stroke-ink dark:fill-night dark:stroke-snow" strokeWidth={1.5} />
        )}
      </svg>
      <ElevationLine profile={route.profile} className={cn(side && 'sm:col-start-2 sm:row-start-2 sm:h-12')} />
      <figcaption className={cn('min-w-0 space-y-0.5', side && 'sm:col-start-2 sm:row-start-1 sm:self-end')}>
        {caption && (
          <span className="block font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
            {caption}
          </span>
        )}
        {route.name && (
          <span className="block truncate font-semiwide text-sm font-extrabold text-ink dark:text-snow">{route.name}</span>
        )}
        {facts && (
          <span className="block font-narrow text-xs font-bold tabular-nums text-ink-2 dark:text-snow-2">{facts}</span>
        )}
      </figcaption>
    </figure>
  );
}
