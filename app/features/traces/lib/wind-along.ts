/**
 * Wind along a route sheet's line: a mark every 10 km where the riders' heading is read against
 * the wind they meet there, to show where the route is hard (wind in the face), easy (in the back)
 * or exposed (from the side). Pure functions, no I/O: the forecast at each mark comes from
 * `fetchWindAlong` (weather.ts), with the day's wind at Blanmont as the fallback.
 */
import { angleBetween, WINDOW_PACE_KMH } from '@/app/lib/ride-wind';

/** Distance between two wind marks, km. */
export const WIND_MARK_EVERY_KM = 10;
/** Stretch of road read on each side of a mark to measure the heading there, km. */
const HEADING_HALF_SPAN_KM = 0.4;
/** Departure hour the arrival time at each mark is counted from (the club's Saturday start). */
export const WIND_DEPARTURE_HOUR = 9;

const EARTH_KM = 6371;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Great-circle distance between two [lat, lon] points, km. */
export function haversineKm(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from `a` to `b`, degrees 0–360 (0 = north, 90 = east). */
export function bearingDeg(a: readonly [number, number], b: readonly [number, number]): number {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x =
    Math.cos(rad(a[0])) * Math.sin(rad(b[0])) -
    Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** A point of the route where the wind is read. */
export interface WindMark {
  /** Distance from the start, km. */
  km: number;
  lat: number;
  lon: number;
  /** Where the riders head at this point, degrees (0 = north). */
  heading: number;
}

/** Cumulative distance (km) at each point of the line. */
function cumulativeKm(points: readonly [number, number][]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversineKm(points[i - 1], points[i]));
  return out;
}

/** The point at `km` along the line, interpolated between its two neighbours. */
function pointAt(points: readonly [number, number][], cum: readonly number[], km: number): [number, number] {
  const target = Math.min(Math.max(km, 0), cum[cum.length - 1]);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < target) i++;
  const span = cum[i] - cum[i - 1];
  const t = span > 0 ? (target - cum[i - 1]) / span : 0;
  const [a, b] = [points[i - 1], points[i]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * A mark every `everyKm` along the line (km 10, 20, …, never on the finish), each with the
 * heading measured over ±400 m so a hairpin or a GPS jitter does not turn the arrow around.
 * A route shorter than one step gets one mark halfway.
 */
export function windMarks(points: readonly [number, number][], everyKm = WIND_MARK_EVERY_KM): WindMark[] {
  const clean = points.filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
  if (clean.length < 2 || !(everyKm > 0)) return [];
  const cum = cumulativeKm(clean);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return [];

  const kms: number[] = [];
  for (let km = everyKm; km < total - everyKm / 4; km += everyKm) kms.push(km);
  if (kms.length === 0) kms.push(total / 2);

  return kms.map((km) => {
    const [lat, lon] = pointAt(clean, cum, km);
    const before = pointAt(clean, cum, km - HEADING_HALF_SPAN_KM);
    const after = pointAt(clean, cum, km + HEADING_HALF_SPAN_KM);
    return { km: Math.round(km * 10) / 10, lat, lon, heading: Math.round(bearingDeg(before, after)) };
  });
}

/** Hour (0–23) the riders reach `km` after a `departureHour` start at `paceKmh`. */
export function arrivalHour(km: number, departureHour = WIND_DEPARTURE_HOUR, paceKmh = WINDOW_PACE_KMH): number {
  return Math.min(23, Math.round(departureHour + Math.max(0, km) / paceKmh));
}

/** Where the riders get the wind: in the face, from the side or in the back. */
export type WindSide = 'face' | 'cote' | 'dos';

/** How the wind meets riders heading `heading`. */
export interface WindReading {
  side: WindSide;
  /** For a side wind, the side it comes from; null otherwise. */
  hand: 'gauche' | 'droite' | null;
  /** Headwind part of the wind, km/h: positive slows the riders, negative pushes them. */
  headKmh: number;
}

/**
 * Reads a wind blowing from `fromDeg` at `speedKmh` against a heading: within 45° of the nose it
 * is in the face, within 45° of the back it is in the back, the rest comes from the side.
 */
export function readWind(heading: number, fromDeg: number, speedKmh: number): WindReading {
  const diff = angleBetween(heading, fromDeg);
  const side: WindSide = diff <= 45 ? 'face' : diff >= 135 ? 'dos' : 'cote';
  // Signed angle from the heading to the wind's origin: positive = the wind comes from the right.
  const signed = ((((fromDeg - heading) % 360) + 540) % 360) - 180;
  return {
    side,
    hand: side === 'cote' ? (signed > 0 ? 'droite' : 'gauche') : null,
    headKmh: Math.round(speedKmh * Math.cos(rad(diff))),
  };
}

/** Wind at a point: where it comes from (degrees) and its speed (km/h). */
export interface PointWind {
  fromDeg: number;
  speedKmh: number;
}

/** A wind mark with the wind met there, ready for the map. */
export interface WindArrow extends WindMark, PointWind, WindReading {
  /** Hour the riders reach the mark (0–23). */
  hour: number;
}

/**
 * The arrows of the map: each mark with its own forecast when there is one, else the day's wind
 * at Blanmont. Marks with neither, or a calm (0 km/h), get no arrow.
 */
export function windArrows(
  marks: readonly WindMark[],
  perMark: readonly (PointWind | null)[] | null,
  fallback: PointWind | null
): WindArrow[] {
  return marks.flatMap((mark, i) => {
    const wind = perMark?.[i] ?? fallback;
    if (!wind || !Number.isFinite(wind.fromDeg) || !(wind.speedKmh > 0)) return [];
    const speedKmh = Math.round(wind.speedKmh);
    const fromDeg = Math.round(((wind.fromDeg % 360) + 360) % 360);
    return [{ ...mark, fromDeg, speedKmh, hour: arrivalHour(mark.km), ...readWind(mark.heading, fromDeg, speedKmh) }];
  });
}

/**
 * Kilometres ridden with the wind in the face, from the side and in the back: every stretch of
 * the line is read against the wind of its nearest arrow.
 */
export function windShares(
  points: readonly [number, number][],
  arrows: readonly WindArrow[]
): Record<WindSide, number> {
  const shares: Record<WindSide, number> = { face: 0, cote: 0, dos: 0 };
  const clean = points.filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
  if (clean.length < 2 || arrows.length === 0) return shares;
  let km = 0;
  let a = 0;
  for (let i = 1; i < clean.length; i++) {
    const len = haversineKm(clean[i - 1], clean[i]);
    if (len <= 0) continue;
    const mid = km + len / 2;
    while (a < arrows.length - 1 && Math.abs(arrows[a + 1].km - mid) <= Math.abs(arrows[a].km - mid)) a++;
    const arrow = arrows[a];
    shares[readWind(bearingDeg(clean[i - 1], clean[i]), arrow.fromDeg, arrow.speedKmh).side] += len;
    km += len;
  }
  return { face: Math.round(shares.face), cote: Math.round(shares.cote), dos: Math.round(shares.dos) };
}

/**
 * Legend of the wind arrows, hardest first: `disc` and `arrow` for the SVG marker (the arrow
 * keeps 3:1 against its disc: ink on amber, white on the red and the green), `swatch` for HTML.
 */
export const WIND_SIDES: ReadonlyArray<{
  id: WindSide;
  label: string;
  disc: string;
  arrow: string;
  swatch: string;
}> = [
  { id: 'face', label: 'De face', disc: 'fill-brand', arrow: 'fill-white', swatch: 'bg-brand' },
  { id: 'cote', label: 'De côté', disc: 'fill-ambre', arrow: 'fill-ink', swatch: 'bg-ambre' },
  { id: 'dos', label: 'Dans le dos', disc: 'fill-vert', arrow: 'fill-white', swatch: 'bg-vert' },
];

/**
 * Everything the route sheet map shows of today's wind: the day's wind at Blanmont (9:00
 * departure), the arrows every 10 km and the kilometres per side. The page streams it in after
 * the map (two Open-Meteo calls), so the map is drawn first and the wind lands over it.
 */
export interface RouteWindReading {
  /** Wind at Blanmont, from (degrees) and speed (km/h); null when the forecast is unavailable. */
  wind: { speed: number; direction: number; cardinal: string } | null;
  /** Today's wind every 10 km, read against the riders' heading there. */
  arrows: WindArrow[];
  /** Kilometres with the wind in the face, from the side and in the back. */
  shares: Record<WindSide, number> | null;
}
