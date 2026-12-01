import polylineCodec from '@mapbox/polyline';

export interface ParsedDirection {
  /** Bearing the route heads out on, in degrees (0 = north). */
  bearing: number;
  code: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SO' | 'O' | 'NO';
  label: string;
}

export const LABELS: Record<ParsedDirection['code'], string> = {
  N: 'Nord',
  NE: 'Nord-Est',
  E: 'Est',
  SE: 'Sud-Est',
  S: 'Sud',
  SO: 'Sud-Ouest',
  O: 'Ouest',
  NO: 'Nord-Ouest',
};

export const BEARINGS: Record<ParsedDirection['code'], number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SO: 225,
  O: 270,
  NO: 315,
};

export const DIRECTION_EN_BY_CODE: Record<ParsedDirection['code'], string> = {
  N: 'North',
  NE: 'North-East',
  E: 'East',
  SE: 'South-East',
  S: 'South',
  SO: 'South-West',
  O: 'West',
  NO: 'North-West',
};

const OCTANT_CODES: readonly ParsedDirection['code'][] = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

/** Maps a compass bearing in degrees (0 = North) to its canonical 8-point direction. */
export function bearingToDirection(bearingDeg: number): ParsedDirection {
  const normalized = ((bearingDeg % 360) + 360) % 360;
  const code = OCTANT_CODES[Math.round(normalized / 45) % 8];
  return { code, bearing: BEARINGS[code], label: LABELS[code] };
}

function haversineKm(a: readonly [number, number], b: readonly [number, number]): number {
  const R = 6371;
  const f1 = (a[0] * Math.PI) / 180;
  const f2 = (b[0] * Math.PI) / 180;
  const df = ((b[0] - a[0]) * Math.PI) / 180;
  const dl = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(df / 2) * Math.sin(df / 2) +
    Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

/**
 * Derives the outbound direction of a route from `[lat, lon]` points.
 * Uses start→end for point-to-point routes and start→farthest turnaround for loops.
 * Returns null for tracks shorter than 200 m or with fewer than 2 valid points.
 */
export function computeDirectionFromCoords(
  coords: readonly [number, number][]
): ParsedDirection | null {
  const valid = coords.filter(
    ([lat, lon]) =>
      Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  );
  if (valid.length < 2) return null;

  const start = valid[0];
  const end = valid[valid.length - 1];
  let farthest = start;
  let maxDistKm = 0;

  for (const pt of valid) {
    const d = haversineKm(start, pt);
    if (d > maxDistKm) {
      maxDistKm = d;
      farthest = pt;
    }
  }

  if (maxDistKm < 0.2) return null;

  const endDistKm = haversineKm(start, end);
  const target = endDistKm >= 0.5 * maxDistKm ? end : farthest;

  const f1 = (start[0] * Math.PI) / 180;
  const f2 = (target[0] * Math.PI) / 180;
  const dl = ((target[1] - start[1]) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return bearingToDirection(deg);
}

/** Decodes a Google encoded polyline and computes its canonical route direction. */
export function computeDirectionFromPolyline(
  encodedPolyline?: string | null
): ParsedDirection | null {
  if (!encodedPolyline?.trim()) return null;
  try {
    const decoded = polylineCodec.decode(encodedPolyline) as [number, number][];
    return computeDirectionFromCoords(decoded);
  } catch {
    return null;
  }
}

/**
 * Reads the free-text direction of a route ("↗ Nord Ouest", "← Ouest", "North", "Sud-Est")
 * into a canonical compass point. The words win over any arrow glyph in the source text.
 */
export function parseDirection(direction?: string | null): ParsedDirection | null {
  if (!direction) return null;
  const text = direction
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const north = /\b(nord|north)\b/.test(text);
  const south = /\b(sud|south)\b/.test(text);
  const east = /\b(est|east)\b/.test(text);
  const west = /\b(ouest|west)\b/.test(text);

  let code: ParsedDirection['code'] | null = null;
  if (north && east) code = 'NE';
  else if (north && west) code = 'NO';
  else if (south && east) code = 'SE';
  else if (south && west) code = 'SO';
  else if (north) code = 'N';
  else if (south) code = 'S';
  else if (east) code = 'E';
  else if (west) code = 'O';
  if (!code) return null;
  return { code, bearing: BEARINGS[code], label: LABELS[code] };
}
