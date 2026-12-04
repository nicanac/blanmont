import React from 'react';
import polyline from '@mapbox/polyline';
import { projectToSheet } from './territory';

/**
 * A route printed on the territory sheet (child of `TerritoryMap`): the course in route red over
 * a paper halo, in the sheet's own projection, so it lies on the real roads around Blanmont.
 * Decorative: the facts are printed in words next to the map.
 */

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
      <path
        d={d}
        className="fill-none stroke-(--map-paper)"
        strokeWidth={7}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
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
