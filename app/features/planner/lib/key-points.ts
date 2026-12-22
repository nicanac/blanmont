/**
 * Key points of a route: where the group refills its bottles, eats or stops for coffee. They sit
 * beside the line (a café is rarely on it), so their kilometre is read from the line each time and
 * stays right when the line is edited or reversed. Pure, client-safe.
 */
import { cumulativeM, haversineM, type LatLon } from './geo';

export const KEY_POINT_KINDS = ['eau', 'ravito', 'cafe', 'autre'] as const;
export type KeyPointKind = (typeof KEY_POINT_KINDS)[number];

export interface KeyPoint {
  id: string;
  kind: KeyPointKind;
  name: string;
  lat: number;
  lon: number;
}

/** Key points a trace may hold (`KeyPointsSchema` in validation.ts). */
export const MAX_KEY_POINTS = 30;
export const KEY_POINT_NAME_MAX = 80;

/** French label and default name of each kind, and its GPX symbol (Garmin names). */
export const KEY_POINT_META: Record<KeyPointKind, { label: string; name: string; sym: string }> = {
  eau: { label: 'Eau', name: 'Point d’eau', sym: 'Drinking Water' },
  ravito: { label: 'Ravitaillement', name: 'Ravitaillement', sym: 'Shopping Center' },
  cafe: { label: 'Pause café', name: 'Pause café', sym: 'Restaurant' },
  autre: { label: 'Autre', name: 'Point clé', sym: 'Flag, Blue' },
};

export interface LinePlace {
  /** Point of the line nearest to the place. */
  index: number;
  /** Metres from the start along the line. */
  atM: number;
  /** Metres from the line, as the crow flies. */
  offM: number;
}

/**
 * Nearest place of the line to `p`, on its segments (a straight road has few points). A line that
 * passes twice at the same spot gives the first pass. `d` is `cumulativeM(points)`.
 */
export function placeOnLine(points: readonly LatLon[], d: readonly number[], p: LatLon): LinePlace | null {
  if (!points.length) return null;
  const k = Math.cos((p[0] * Math.PI) / 180);
  let best: LinePlace = { index: 0, atM: 0, offM: haversineM(points[0], p) };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = (b[1] - a[1]) * k;
    const dy = b[0] - a[0];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[1] - a[1]) * k * dx + (p[0] - a[0]) * dy) / len2)) : 0;
    const offM = haversineM(p, [a[0] + t * dy, a[1] + t * (b[1] - a[1])]);
    // One metre better, not a hair: the second pass of an out-and-back never wins on rounding.
    if (offM < best.offM - 1) best = { index: t < 0.5 ? i - 1 : i, atM: d[i - 1] + t * (d[i] - d[i - 1]), offM };
  }
  return best;
}

export type PlacedKeyPoint<T extends { lat: number; lon: number } = KeyPoint> = T & { atM: number; offM: number };

/** The points with their kilometre on the line, in riding order. */
export function placeAlong<T extends { lat: number; lon: number }>(points: readonly LatLon[], items: readonly T[]): PlacedKeyPoint<T>[] {
  if (!items.length) return [];
  const d = cumulativeM(points);
  return items
    .map((item) => {
      const at = placeOnLine(points, d, [item.lat, item.lon]);
      return { ...item, atM: at?.atM ?? 0, offM: at?.offM ?? 0 };
    })
    .sort((a, b) => a.atM - b.atM);
}
