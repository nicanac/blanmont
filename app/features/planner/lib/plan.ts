/**
 * What the route planner says about a line: distance, climb and time at the club pace, the wind
 * along it for a departure, whether the other way round is kinder, the best hours to leave that
 * day and what to wear. `describePlan` is pure; `buildPlan` adds the weather request.
 */
import polylineCodec from '@mapbox/polyline';
import { ascentM, cumulativeM, lengthM as lineLength, smoothElevation, type LatLon } from './geo';
import type { Route } from './routing';
import { brusselsParts } from './time';
import {
  analyseWind,
  fetchWeatherGrid,
  kitFor,
  rateSlots,
  weatherAt,
  weatherPlaces,
  windCost,
  type Hour,
  type Kit,
  type WeatherGrid,
  type WindQuarter,
  type WindReport,
} from './wind';

/** The club's pace (km/h) when the admin does not give one. */
export const CLUB_PACE_KMH = 26;
/** The forecast reaches 15 days ahead. */
export const FORECAST_DAYS = 15;

export interface PlanSlot {
  time: string;
  cost: number;
  face: number;
  dos: number;
  meanHeadKmh: number;
  windKmh: number;
  windFrom: number;
  tempC: number | null;
  rainProb: number | null;
}

export interface PlanReverse {
  shares: Record<WindQuarter, number>;
  meanHeadKmh: number;
  secondHalfKmh: number;
  /** Wind cost of the other way round and of the way chosen (lower is kinder). */
  cost: number;
  costNow: number;
}

export interface PlanResult {
  /** The line, Google encoded polyline (precision 5). */
  polyline: string;
  ele: number[] | null;
  lengthM: number;
  ascentM: number | null;
  durationS: number;
  speedKmh: number;
  /** Departure, UTC ISO. */
  depart: string;
  wind: WindReport | null;
  reverse: PlanReverse | null;
  weather: Hour | null;
  kit: Kit | null;
  slots: PlanSlot[];
  /** What the captains should know about the wind (echelons, a hard way home). */
  notes: string[];
  weatherError: string | null;
}

/** The club notes of a wind report: side wind strong enough for echelons, a headwind home. */
export function windNotes(wind: WindReport | null): string[] {
  if (!wind) return [];
  const notes: string[] = [];
  const side = wind.shares.gauche + wind.shares.droite;
  if (side >= 0.35 && wind.meanWindKmh >= 25) {
    notes.push(`Vent de côté fort sur ${Math.round(side * 100)} % du parcours : bordures probables, roulez groupés et abrités.`);
  }
  if (wind.secondHalfKmh >= 8) {
    notes.push(`Retour vent de face (${Math.round(wind.secondHalfKmh)} km/h contre en moyenne) : gardez des forces pour la fin.`);
  }
  return notes;
}

/** Everything the planner shows about `route` for a departure at `depart`, with the weather of `grid`. */
export function describePlan(
  route: Route,
  grid: WeatherGrid | null,
  input: { depart: Date; speedKmh: number },
  now: Date = new Date()
): Omit<PlanResult, 'weatherError'> {
  const { points } = route;
  const length = route.lengthM || lineLength(points);
  const timeAt = (atM: number): Date => new Date(input.depart.getTime() + (atM / 1000 / input.speedKmh) * 3_600_000);
  const wind = grid ? analyseWind(points, timeAt, grid) : null;
  // The same line ridden the other way round, leaving at the same hour.
  const back = grid && wind ? analyseWind([...points].reverse(), timeAt, grid) : null;
  const reverse: PlanReverse | null =
    back && wind
      ? {
          shares: back.shares,
          meanHeadKmh: back.meanHeadKmh,
          secondHalfKmh: back.secondHalfKmh,
          cost: windCost(back),
          costNow: windCost(wind),
        }
      : null;
  const startHour = grid && points.length ? weatherAt(grid, points[0], input.depart) : null;
  const slots: PlanSlot[] = grid
    ? rateSlots(points, input.speedKmh, grid, brusselsParts(input.depart).date, now)
        .slice(0, 14)
        .map((s) => ({
          time: s.time,
          cost: Math.round(s.cost * 10) / 10,
          face: s.report.shares.face,
          dos: s.report.shares.dos,
          meanHeadKmh: s.report.meanHeadKmh,
          windKmh: s.hour.windKmh,
          windFrom: s.hour.windFrom,
          tempC: s.hour.tempC,
          rainProb: s.hour.rainProb,
        }))
    : [];
  let climb = route.ascentM;
  if (climb === null && route.ele) climb = ascentM(smoothElevation(cumulativeM(points), route.ele));
  return {
    polyline: polylineCodec.encode(points),
    ele: route.ele ? route.ele.map((e) => Math.round(e)) : null,
    lengthM: Math.round(length),
    ascentM: climb === null ? null : Math.round(climb),
    durationS: Math.round((length / 1000 / input.speedKmh) * 3600),
    speedKmh: input.speedKmh,
    depart: input.depart.toISOString(),
    wind,
    reverse,
    weather: startHour,
    kit: startHour ? kitFor(startHour, input.speedKmh) : null,
    slots,
    notes: windNotes(wind),
  };
}

/** `describePlan` with the weather fetched along the line; a weather failure leaves the rest of the plan. */
export async function buildPlan(
  route: Route,
  input: { depart: Date; speedKmh: number },
  fetcher: typeof fetch = fetch,
  now: Date = new Date()
): Promise<PlanResult> {
  let grid: WeatherGrid | null = null;
  let weatherError: string | null = null;
  try {
    grid = await fetchWeatherGrid(weatherPlaces(route.points, cumulativeM(route.points)), input.depart, fetcher);
  } catch (e) {
    weatherError = e instanceof Error ? e.message : 'le service météo ne répond pas';
  }
  return { ...describePlan(route, grid, input, now), weatherError };
}

/** Points of a planned line, decoded from its polyline. */
export function planPoints(plan: Pick<PlanResult, 'polyline'>): LatLon[] {
  try {
    return polylineCodec.decode(plan.polyline) as LatLon[];
  } catch {
    return [];
  }
}
