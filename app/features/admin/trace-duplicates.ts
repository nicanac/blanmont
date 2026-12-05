import polylineCodec from '@mapbox/polyline';
import type { Trace } from '@/app/types';

/**
 * Finds catalogue routes that look like the one being added, so an admin sees « this route
 * is already in the catalogue » before saving a second copy. Pure: the server action feeds
 * it the catalogue, the tests feed it fixtures.
 *
 * Two routes are « the same » when their names match once accents, case and punctuation are
 * dropped, or when they leave from the same place (within `START_RADIUS_M`) with nearly the
 * same length (within `DISTANCE_TOLERANCE` or 1 km, whichever is larger).
 */

export interface DuplicateCandidate {
  name?: string;
  distanceKm?: number;
  /** Departure `[lat, lon]`, when the track is known. */
  start?: [number, number] | null;
}

export interface SimilarTrace {
  id: string;
  name: string;
  distanceKm: number;
  /** `name`: same name; `shape`: same departure and nearly the same length. */
  reason: 'name' | 'shape';
}

export const START_RADIUS_M = 500;
export const DISTANCE_TOLERANCE = 0.03;

/** Lower case, no accents, words separated by single spaces. */
export function normalizeTraceName(name: string | undefined | null): string {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** First `[lat, lon]` of an encoded polyline, or null. */
export function polylineStart(encoded: string | undefined | null): [number, number] | null {
  if (!encoded) return null;
  try {
    const first = (polylineCodec.decode(encoded) as [number, number][]).find(
      ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
    );
    return first ?? null;
  } catch {
    return null;
  }
}

/** Great-circle distance in metres between two `[lat, lon]` points. */
function metresBetween(a: [number, number], b: [number, number]): number {
  const R = 6371e3;
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

type CatalogueTrace = Pick<Trace, 'id' | 'name' | 'distance' | 'startCoords' | 'polyline'>;

export function findSimilarTraces(
  candidate: DuplicateCandidate,
  traces: ReadonlyArray<CatalogueTrace>,
  max = 3
): SimilarTrace[] {
  const name = normalizeTraceName(candidate.name);
  const km = candidate.distanceKm;
  const start = candidate.start ?? null;
  const found: SimilarTrace[] = [];

  for (const trace of traces) {
    const sameName = name.length >= 3 && normalizeTraceName(trace.name) === name;
    let sameShape = false;
    if (!sameName && start && typeof km === 'number' && km > 0 && Number.isFinite(trace.distance)) {
      const tolerance = Math.max(1, km * DISTANCE_TOLERANCE);
      if (Math.abs(trace.distance - km) <= tolerance) {
        const traceStart = trace.startCoords ?? polylineStart(trace.polyline);
        sameShape = Boolean(traceStart && metresBetween(start, traceStart) <= START_RADIUS_M);
      }
    }
    if (sameName || sameShape) {
      found.push({ id: trace.id, name: trace.name, distanceKm: trace.distance, reason: sameName ? 'name' : 'shape' });
      if (found.length >= max) break;
    }
  }
  return found;
}
