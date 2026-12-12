/**
 * Wind advice for the trace linker (/admin/traces): which way a ride should head out given the
 * forecast wind over its window. Rule of the club: ride out into the wind, come home with it in
 * the back. Pure functions, no I/O: the hourly forecast comes from `fetchHourlyForecast`
 * (weather.ts) and is read again whenever it is refreshed, so the advice follows the forecast.
 */
import type { HourlySeries } from './weather';
import type { CatalogTraceOption } from './event-trace';
import { bearingToDirection, LABELS, type ParsedDirection } from '../utils/direction';
import { parseHour } from './weather';

/** Below this mean speed (km/h) the direction hardly matters: no advice is given. */
export const CALM_KMH = 10;
/** A wind that turns by this much or more (degrees) over the ride is said to turn. */
export const TURN_DEG = 45;
/** Under this steadiness (0–1) the wind blows from everywhere over the window: no heading. */
const STEADY_MIN = 0.5;
/**
 * Pace used to size the window from the longest announced distance (km/h); also the pace the
 * route sheet's wind arrows count the arrival time at each mark with (`wind-along.ts`).
 */
export const WINDOW_PACE_KMH = 26;

/** Forecast wind over a ride window. */
export interface RideWind {
  /** Mean direction the wind comes from (degrees), speed-weighted over the window. */
  fromDeg: number;
  /** Mean speed over the window, km/h. */
  speedKmh: number;
  /** Strongest gust over the window, km/h. */
  gustsKmh: number;
  /** Wind direction at departure and at the end of the window (degrees). */
  startFromDeg: number;
  endFromDeg: number;
  /** Signed turn from departure to the end, degrees in (-180, 180]; positive = veers clockwise. */
  turnDeg: number;
  /** 1 = the wind keeps one direction over the window, 0 = it blows from all sides. */
  steadiness: number;
  /** First and last hour of the window, 0–23. */
  startHour: number;
  endHour: number;
}

/** Why there is no wind for a ride. */
export type NoWindReason = 'beyond' | 'past' | 'missing';

/** Smallest angle between two directions, 0–180. */
export function angleBetween(a: number, b: number): number {
  const raw = Math.abs((((a - b) % 360) + 360) % 360);
  return raw > 180 ? 360 - raw : raw;
}

/** Signed turn from `a` to `b`, in (-180, 180]. */
function signedTurn(a: number, b: number): number {
  const d = (((b - a) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

/** Numbers of a calendar distance text ("70-90", "60 / 85 / 110 km"), in order. */
function distanceNumbers(distances?: string): number[] {
  return (distances?.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((n) => Number(n.replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0);
}

/** Smallest and largest announced distance, or null when the text has none. */
export function distanceRange(distances?: string): [number, number] | null {
  const nums = distanceNumbers(distances);
  return nums.length ? [Math.min(...nums), Math.max(...nums)] : null;
}

/** How long the ride lasts, in hours, from its longest announced distance (2 to 6, default 3). */
export function rideWindowHours(distances?: string): number {
  const range = distanceRange(distances);
  if (!range) return 3;
  return Math.min(6, Math.max(2, Math.ceil(range[1] / WINDOW_PACE_KMH)));
}

/**
 * Wind over the ride window (departure hour to departure + `hours`), from the hourly forecast.
 * `{ reason }` when the forecast does not cover the ride: beyond its last day, already past,
 * or without wind data.
 */
export function rideWindFrom(
  hourly: HourlySeries | null,
  isoDate: string,
  departure?: string,
  hours = 3
): RideWind | { reason: NoWindReason } {
  const times = hourly?.time ?? [];
  const speeds = hourly?.wind_speed_10m;
  const dirs = hourly?.wind_direction_10m;
  if (!hourly || !times.length || !speeds || !dirs) return { reason: 'missing' };

  const start = parseHour(departure);
  const startIdx = times.indexOf(`${isoDate}T${String(start).padStart(2, '0')}:00`);
  if (startIdx === -1) {
    const lastDay = times[times.length - 1].slice(0, 10);
    const firstDay = times[0].slice(0, 10);
    if (isoDate > lastDay) return { reason: 'beyond' };
    if (isoDate < firstDay) return { reason: 'past' };
    return { reason: 'missing' };
  }

  const span = Math.max(1, Math.ceil(hours));
  const samples: { speed: number; dir: number; gust: number }[] = [];
  for (let i = startIdx; i <= startIdx + span && i < times.length; i++) {
    const speed = speeds[i];
    const dir = dirs[i];
    if (typeof speed !== 'number' || typeof dir !== 'number' || !Number.isFinite(speed) || !Number.isFinite(dir)) {
      continue;
    }
    const gust = hourly.wind_gusts_10m?.[i];
    samples.push({ speed, dir, gust: typeof gust === 'number' && Number.isFinite(gust) ? gust : speed });
  }
  if (!samples.length) return { reason: 'missing' };

  // Speed-weighted vector mean: a strong south-west wind outweighs a light northern breeze.
  let u = 0;
  let v = 0;
  for (const s of samples) {
    u += s.speed * Math.sin((s.dir * Math.PI) / 180);
    v += s.speed * Math.cos((s.dir * Math.PI) / 180);
  }
  const total = samples.reduce((sum, s) => sum + s.speed, 0);
  const fromDeg = Math.round(((Math.atan2(u, v) * 180) / Math.PI + 360) % 360);
  const startFromDeg = samples[0].dir;
  const endFromDeg = samples[samples.length - 1].dir;

  return {
    fromDeg: fromDeg === 360 ? 0 : fromDeg,
    speedKmh: Math.round(total / samples.length),
    gustsKmh: Math.round(Math.max(...samples.map((s) => s.gust))),
    startFromDeg,
    endFromDeg,
    turnDeg: Math.round(signedTurn(startFromDeg, endFromDeg)),
    steadiness: total > 0 ? Math.hypot(u, v) / total : 0,
    startHour: start,
    endHour: (start + span) % 24,
  };
}

/** What to tell the admin about a ride's wind. */
export type WindAdvice =
  | { kind: 'calm' }
  | { kind: 'variable' }
  /** Head out towards `heading` (where the wind comes from), come home with it in the back. */
  | { kind: 'head-out'; heading: ParsedDirection };

export function windAdvice(wind: RideWind): WindAdvice {
  if (wind.speedKmh < CALM_KMH) return { kind: 'calm' };
  if (wind.steadiness < STEADY_MIN) return { kind: 'variable' };
  return { kind: 'head-out', heading: bearingToDirection(wind.fromDeg) };
}

/** How a route's way out sits with the wind. */
export type WindFit = 'face' | 'cote' | 'dos';

/**
 * `face`: the way out is into the wind (within 45°), the way home has it in the back;
 * `dos`: the opposite, the hard part comes at the end; `cote`: crosswind.
 */
export function windFit(routeBearing: number, windFromDeg: number): WindFit {
  const diff = angleBetween(routeBearing, windFromDeg);
  if (diff <= 45) return 'face';
  if (diff >= 135) return 'dos';
  return 'cote';
}

export interface TraceSuggestion {
  trace: CatalogTraceOption;
  /** Angle between the way out and the wind, 0–45. */
  offDeg: number;
}

/**
 * Catalogue traces that head out into the wind, best first: closest to the wind, then closest to
 * the announced distances. Traces within the announced distances (±10 km) come first; when none
 * of them fits the wind, any length is offered.
 */
export function suggestTraces(
  traces: CatalogTraceOption[],
  wind: RideWind,
  distances?: string,
  limit = 3
): TraceSuggestion[] {
  const range = distanceRange(distances);
  const mid = range ? (range[0] + range[1]) / 2 : null;
  const fitting = traces
    .filter((t) => t.direction && windFit(t.direction.bearing, wind.fromDeg) === 'face')
    .map((trace) => ({ trace, offDeg: Math.round(angleBetween(trace.direction!.bearing, wind.fromDeg)) }));
  const inRange = range
    ? fitting.filter((s) => s.trace.distance >= range[0] - 10 && s.trace.distance <= range[1] + 10)
    : fitting;
  const pool = inRange.length ? inRange : fitting;
  return pool
    .sort(
      (a, b) =>
        a.offDeg - b.offDeg ||
        (mid === null ? 0 : Math.abs(a.trace.distance - mid) - Math.abs(b.trace.distance - mid)) ||
        a.trace.name.localeCompare(b.trace.name, 'fr')
    )
    .slice(0, limit);
}

/** "Sud-Ouest" for a wind direction in degrees. */
export function windLabel(fromDeg: number): string {
  return LABELS[bearingToDirection(fromDeg).code];
}
