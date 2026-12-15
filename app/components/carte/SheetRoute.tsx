import React from 'react';
import polyline from '@mapbox/polyline';
import { projectToSheet } from './territory';

/**
 * A route printed on the territory sheet (child of `TerritoryMap`): the course in route red over
 * a route-red casing, in the sheet's own projection, so it lies on the real roads around Blanmont.
 * The casing is two flat translucent strokes (a highlighter wash, as on a printed map), never a
 * blur: it lifts the course off the map's own red roads by day and by night.
 * Decorative: the facts are printed in words next to the map.
 */

/** The casing under the 3px route line: stroke width (px, non-scaling) and tint, outer then inner. */
const CASING = [
  { width: 13, className: 'stroke-brand-vif/12' },
  { width: 7, className: 'stroke-brand-vif/25' },
] as const;

/** SVG path data of an encoded polyline in sheet % (viewBox 0 0 100 100); null when undrawable. */
export function sheetRoutePath(encoded: string | null | undefined): string | null {
  if (!encoded) return null;
  let points: [number, number][];
  try {
    points = polyline.decode(encoded) as [number, number][];
  } catch {
    return null;
  }
  const kept = points.filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
  if (kept.length < 2) return null;
  return kept
    .map(([lat, lon], i) => {
      const { x, y } = projectToSheet(lat, lon);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join('');
}

export function SheetRoute({ polyline: encoded }: { polyline: string }): React.ReactElement | null {
  const d = sheetRoutePath(encoded);
  if (!d) return null;
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
      {CASING.map(({ width, className }) => (
        <path
          key={width}
          d={d}
          className={`fill-none ${className}`}
          data-casing=""
          strokeWidth={width}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d={d}
        className="fill-none stroke-brand-vif"
        strokeWidth={3}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
