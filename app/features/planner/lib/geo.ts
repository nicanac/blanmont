/**
 * Geometry of a planned route: distances along the line, thinning a dense GPX and the elevation
 * profile the route sheet chart reads. Pure functions, no I/O; runs on the server and in the browser.
 */
import { haversineKm } from '@/app/features/traces/lib/wind-along';

/** [latitude, longitude]. */
export type LatLon = [number, number];

/** Distance between two points, metres. */
export function haversineM(a: LatLon, b: LatLon): number {
  return haversineKm(a, b) * 1000;
}

/** Cumulative distance (metres) at each point of the line. */
export function cumulativeM(points: readonly LatLon[]): number[] {
  const out: number[] = points.length ? [0] : [];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversineM(points[i - 1], points[i]));
  return out;
}

/** Length of the line, metres. */
export function lengthM(points: readonly LatLon[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversineM(points[i - 1], points[i]);
  return total;
}

/** Distance from `p` to the segment a–b, metres (flat projection: fine at the scale of a road). */
function distToSegmentM(p: LatLon, a: LatLon, b: LatLon): number {
  const k = Math.cos((p[0] * Math.PI) / 180);
  const ax = a[1] * k;
  const ay = a[0];
  const bx = b[1] * k;
  const by = b[0];
  const px = p[1] * k;
  const py = p[0];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return haversineM(p, [ay + t * dy, (ax + t * dx) / k]);
}

/**
 * Indices kept by a Douglas–Peucker pass at `toleranceM`: the first and last point always stay.
 * Iterative, so a 60,000-point recording does not overflow the stack.
 */
export function simplifyIndices(points: readonly LatLon[], toleranceM: number): number[] {
  if (points.length <= 2) return points.map((_, i) => i);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = distToSegmentM(points[i], points[from], points[to]);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at !== -1 && worst > toleranceM) {
      keep[at] = 1;
      stack.push([from, at], [at, to]);
    }
  }
  const out: number[] = [];
  keep.forEach((k, i) => k && out.push(i));
  return out;
}

/**
 * The line thinned until it holds at most `max` points (tolerance doubled from 2 m), with its
 * elevations kept at the same indices so the profile still matches the line.
 */
export function thinLine(
  points: readonly LatLon[],
  ele: readonly number[] | null,
  max: number
): { points: LatLon[]; ele: number[] | null } {
  if (points.length <= max) return { points: [...points], ele: ele ? [...ele] : null };
  let tolerance = 2;
  let idx = simplifyIndices(points, tolerance);
  while (idx.length > max && tolerance < 200) {
    tolerance *= 2;
    idx = simplifyIndices(points, tolerance);
  }
  return { points: idx.map((i) => points[i]), ele: ele ? idx.map((i) => ele[i]) : null };
}

/** Elevation smoothed over a moving window (metres of road), to drop GPS and DEM noise before summing the climb. */
export function smoothElevation(d: readonly number[], ele: readonly number[], windowM = 120): number[] {
  const out: number[] = [];
  let lo = 0;
  let hi = 0;
  let sum = 0;
  for (let i = 0; i < ele.length; i++) {
    while (hi < ele.length && d[hi] <= d[i] + windowM / 2) sum += ele[hi++];
    while (d[lo] < d[i] - windowM / 2) sum -= ele[lo++];
    out.push(sum / (hi - lo));
  }
  return out;
}

/** Climb (m D+) of an elevation series: rises under `threshold` metres in a row are noise. */
export function ascentM(ele: readonly number[], threshold = 2): number {
  let total = 0;
  let base = ele[0] ?? 0;
  for (const e of ele) {
    if (e - base >= threshold) {
      total += e - base;
      base = e;
    } else if (e < base) base = e;
  }
  return total;
}

/**
 * [distanceKm, elevationM] samples for the route sheet's ElevationProfile, at most `max` of them,
 * each with the index of its point on the line (to move the map cursor while scrubbing).
 */
export function profileSamples(
  points: readonly LatLon[],
  ele: readonly number[],
  max = 400
): { samples: [number, number][]; index: number[] } {
  if (points.length !== ele.length || points.length < 2) return { samples: [], index: [] };
  const d = cumulativeM(points);
  const step = Math.max(1, Math.ceil(points.length / max));
  const samples: [number, number][] = [];
  const index: number[] = [];
  for (let i = 0; i < points.length; i += step) {
    samples.push([Math.round(d[i] / 10) / 100, Math.round(ele[i])]);
    index.push(i);
  }
  const last = points.length - 1;
  if (index[index.length - 1] !== last) {
    samples.push([Math.round(d[last] / 10) / 100, Math.round(ele[last])]);
    index.push(last);
  }
  return { samples, index };
}

/**
 * Elevation at each point of a line from a stored [distanceKm, elevationM] profile (a catalogue
 * trace keeps its profile apart from its polyline), interpolated by distance. Null without a profile.
 */
export function elevationFromProfile(
  points: readonly LatLon[],
  profile: readonly [number, number][] | null | undefined
): number[] | null {
  const clean = (profile ?? []).filter(([k, e]) => Number.isFinite(k) && Number.isFinite(e));
  if (clean.length < 2 || points.length < 2) return null;
  const d = cumulativeM(points);
  const scale = clean[clean.length - 1][0] > 0 ? d[d.length - 1] / 1000 / clean[clean.length - 1][0] : 1;
  let j = 1;
  return d.map((m) => {
    const km = m / 1000 / scale;
    while (j < clean.length - 1 && clean[j][0] < km) j++;
    const [k0, e0] = clean[j - 1];
    const [k1, e1] = clean[j];
    const t = k1 > k0 ? Math.max(0, Math.min(1, (km - k0) / (k1 - k0))) : 0;
    return e0 + (e1 - e0) * t;
  });
}
