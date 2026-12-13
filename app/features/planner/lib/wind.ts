/**
 * Wind and weather along a planned route (back-office route planner): hourly Open-Meteo data at a
 * few places of the line, read against the riders' heading piece by piece, the best departure
 * hour of the day and what to wear. The wind is told as the rider feels it, in four sides: in the
 * face, from the left, from the right, in the back, with the route sheet's 45° / 135° limits
 * (`readWind`), so the planner and the route sheet tell the same story for one trace.
 * Pure functions except `fetchWeatherGrid`.
 */
import { bearingDeg, readWind } from '@/app/features/traces/lib/wind-along';
import { haversineM, lengthM, type LatLon } from './geo';
import { brusselsParts } from './time';

export interface Hour {
  /** Start of the hour, UTC ISO. */
  time: string;
  windKmh: number;
  /** Where the wind comes FROM, degrees (0 = north). */
  windFrom: number;
  gustKmh: number | null;
  tempC: number | null;
  rainProb: number | null;
  rainMm: number | null;
  /** Daylight at that hour (Open-Meteo `is_day`); null when the forecast does not say. */
  isDay: boolean | null;
}

/** Hourly weather at a few places of the route: each piece of road reads the nearest place. */
export interface WeatherGrid {
  places: LatLon[];
  hours: Hour[][];
}

/** The side the rider gets the wind from. */
export type WindQuarter = 'face' | 'gauche' | 'droite' | 'dos';

export const WIND_QUARTERS: readonly WindQuarter[] = ['face', 'gauche', 'droite', 'dos'];

export interface WindStretch {
  fromM: number;
  toM: number;
  quarter: WindQuarter;
  /** Where the wind comes from over this stretch, degrees (for the arrows of the map). */
  windFrom: number;
  windKmh: number;
  /** Indices of the first and last point of the stretch on the line. */
  from: number;
  to: number;
}

export interface WindReport {
  /** Share of the distance (0–1) per side. */
  shares: Record<WindQuarter, number>;
  /** Distance-weighted headwind component, km/h (negative = pushed). */
  meanHeadKmh: number;
  /** The same over the first and the second half of the route. */
  firstHalfKmh: number;
  secondHalfKmh: number;
  meanWindKmh: number;
  /** Mean direction the wind comes from, degrees. */
  meanFrom: number;
  stretches: WindStretch[];
}

const FORECAST = process.env.OPEN_METEO_URL ?? 'https://api.open-meteo.com/v1/forecast';
const VARS =
  'temperature_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
/** Places asked to Open-Meteo for one route (one request, comma-separated coordinates). */
export const MAX_WEATHER_PLACES = 8;
/** Distance between two weather places along the route, metres. */
const PLACE_EVERY_M = 20_000;

/** The places of the line whose weather is asked: the start, then one every 20 km (8 at most). */
export function weatherPlaces(points: readonly LatLon[], cum: readonly number[]): LatLon[] {
  if (!points.length) return [];
  const total = cum[cum.length - 1] ?? 0;
  const every = Math.max(PLACE_EVERY_M, total / (MAX_WEATHER_PLACES - 1));
  const out: LatLon[] = [points[0]];
  let next = every;
  for (let i = 1; i < points.length && out.length < MAX_WEATHER_PLACES; i++) {
    if (cum[i] >= next) {
      out.push(points[i]);
      next += every;
    }
  }
  return out;
}

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
const num = (a: unknown, i: number): number | null =>
  Array.isArray(a) && typeof a[i] === 'number' && Number.isFinite(a[i]) ? (a[i] as number) : null;

/** Hours of one Open-Meteo `hourly` block (UTC times), skipping hours without wind. */
export function hoursOf(hourly: unknown): Hour[] {
  const h = hourly as Record<string, unknown> | null;
  if (!h || !Array.isArray(h.time)) return [];
  const out: Hour[] = [];
  (h.time as string[]).forEach((time, i) => {
    const wind = num(h.wind_speed_10m, i);
    const dir = num(h.wind_direction_10m, i);
    if (wind === null || dir === null) return;
    out.push({
      time: `${time}:00Z`,
      windKmh: wind,
      windFrom: dir,
      gustKmh: num(h.wind_gusts_10m, i),
      tempC: num(h.temperature_2m, i),
      rainProb: num(h.precipitation_probability, i),
      rainMm: num(h.precipitation, i),
      isDay: num(h.is_day, i) === null ? null : num(h.is_day, i) === 1,
    });
  });
  return out;
}

/**
 * Hourly weather at `places` from the start of the departure's day to the end of the next, in
 * one request. Throws a French message the planner shows as is.
 */
export async function fetchWeatherGrid(
  places: readonly LatLon[],
  depart: Date,
  fetcher: typeof fetch = fetch
): Promise<WeatherGrid> {
  if (!places.length) throw new Error('aucun point à interroger');
  const url = new URL(FORECAST);
  url.searchParams.set('latitude', places.map((p) => p[0].toFixed(3)).join(','));
  url.searchParams.set('longitude', places.map((p) => p[1].toFixed(3)).join(','));
  url.searchParams.set('hourly', VARS);
  url.searchParams.set('wind_speed_unit', 'kmh');
  url.searchParams.set('timezone', 'UTC');
  url.searchParams.set('start_date', isoDay(new Date(depart.getTime() - 12 * 3_600_000)));
  url.searchParams.set('end_date', isoDay(new Date(depart.getTime() + 36 * 3_600_000)));
  const res = await fetcher(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`le service météo a répondu ${res.status}`);
  const body: unknown = await res.json();
  // One place answers an object, several an array of them.
  const answers = (Array.isArray(body) ? body : [body]) as { hourly?: unknown }[];
  const hours = places.map((_, i) => hoursOf(answers[i]?.hourly));
  if (hours.every((h) => h.length === 0)) throw new Error('le service météo n’a envoyé aucune donnée horaire');
  return { places: [...places], hours };
}

/** The hour that covers `when` (within two hours), or null. */
export function hourAt(hours: readonly Hour[], when: Date): Hour | null {
  if (!hours.length) return null;
  const t = when.getTime();
  let best = hours[0];
  let gap = Infinity;
  for (const h of hours) {
    const g = Math.abs(Date.parse(h.time) + 1_800_000 - t);
    // `<=`: exactly on the hour belongs to the hour that starts there (hours ascend).
    if (g <= gap) {
      gap = g;
      best = h;
    }
  }
  return gap <= 2 * 3_600_000 ? best : null;
}

/** Index of the weather place nearest to `p`. */
export function nearestPlace(places: readonly LatLon[], p: LatLon): number {
  let best = 0;
  let gap = Infinity;
  places.forEach((q, i) => {
    const g = haversineM(p, q);
    if (g < gap) {
      gap = g;
      best = i;
    }
  });
  return best;
}

/** The weather a rider meets at `p` at `when`. */
export function weatherAt(grid: WeatherGrid, p: LatLon, when: Date): Hour | null {
  return hourAt(grid.hours[nearestPlace(grid.places, p)] ?? [], when) ?? hourAt(grid.hours[0] ?? [], when);
}

/** The side a wind blowing from `windFrom` hits a rider heading `heading`. */
export function quarterOf(heading: number, windFrom: number): WindQuarter {
  const r = readWind(heading, windFrom, 1);
  if (r.side === 'face') return 'face';
  if (r.side === 'dos') return 'dos';
  return r.hand === 'gauche' ? 'gauche' : 'droite';
}

/** Headwind component: positive = in the face, negative = in the back. */
export function headComponent(heading: number, windFrom: number, speed: number): number {
  const diff = Math.abs(((((heading - windFrom) % 360) + 540) % 360) - 180);
  return speed * Math.cos((diff * Math.PI) / 180);
}

/**
 * Wind over a line. `timeAt(atM)` gives the instant the riders reach `atM` metres. The line is read
 * in ~150 m pieces (a twisty road does not flip side at every point), merged into stretches of
 * one side, a piece under `minStretchM / 2` joining the stretch before it.
 */
export function analyseWind(
  points: readonly LatLon[],
  timeAt: (atM: number) => Date,
  grid: WeatherGrid,
  minStretchM = 300
): WindReport | null {
  if (points.length < 2) return null;
  const share: Record<WindQuarter, number> = { face: 0, gauche: 0, droite: 0, dos: 0 };
  let total = 0;
  let headSum = 0;
  let windSum = 0;
  let sx = 0;
  let sy = 0;
  const pieces: { atM: number; len: number; quarter: WindQuarter; from: number; kmh: number; comp: number; i: number }[] = [];
  let at = 0;
  let pieceStart = 0;
  let pieceLen = 0;
  for (let i = 1; i < points.length; i++) {
    pieceLen += haversineM(points[i - 1], points[i]);
    if (pieceLen < 150 && i < points.length - 1) continue;
    const h = weatherAt(grid, points[pieceStart], timeAt(at));
    if (h && pieceLen > 0) {
      const heading = bearingDeg(points[pieceStart], points[i]);
      const quarter = quarterOf(heading, h.windFrom);
      const comp = headComponent(heading, h.windFrom, h.windKmh);
      share[quarter] += pieceLen;
      headSum += comp * pieceLen;
      windSum += h.windKmh * pieceLen;
      sx += Math.sin((h.windFrom * Math.PI) / 180) * pieceLen;
      sy += Math.cos((h.windFrom * Math.PI) / 180) * pieceLen;
      total += pieceLen;
      pieces.push({ atM: at, len: pieceLen, quarter, from: h.windFrom, kmh: h.windKmh, comp, i: pieceStart });
    }
    at += pieceLen;
    pieceStart = i;
    pieceLen = 0;
  }
  if (!total) return null;

  const stretches: WindStretch[] = [];
  pieces.forEach((p, k) => {
    const endIndex = k + 1 < pieces.length ? pieces[k + 1].i : points.length - 1;
    const last = stretches[stretches.length - 1];
    if (last && (last.quarter === p.quarter || p.len < minStretchM / 2)) {
      last.toM = p.atM + p.len;
      last.to = endIndex;
    } else {
      stretches.push({
        fromM: p.atM,
        toM: p.atM + p.len,
        quarter: p.quarter,
        windFrom: Math.round(p.from),
        windKmh: Math.round(p.kmh),
        from: p.i,
        to: endIndex,
      });
    }
  });

  const half = at / 2;
  let h1 = 0;
  let l1 = 0;
  let h2 = 0;
  let l2 = 0;
  for (const p of pieces) {
    if (p.atM + p.len / 2 < half) {
      h1 += p.comp * p.len;
      l1 += p.len;
    } else {
      h2 += p.comp * p.len;
      l2 += p.len;
    }
  }
  const meanFrom = (Math.atan2(sx, sy) * 180) / Math.PI;
  return {
    shares: {
      face: share.face / total,
      gauche: share.gauche / total,
      droite: share.droite / total,
      dos: share.dos / total,
    },
    meanHeadKmh: headSum / total,
    firstHalfKmh: l1 ? h1 / l1 : 0,
    secondHalfKmh: l2 ? h2 / l2 : 0,
    meanWindKmh: windSum / total,
    meanFrom: Math.round((meanFrom + 360) % 360),
    stretches,
  };
}

/**
 * How hard a route is in a given wind, lower = kinder: the mean headwind, the way home counting
 * double (a headwind on fresh legs costs less than one after three hours; the club rides out into
 * the wind and comes home with it in the back).
 */
export function windCost(r: WindReport): number {
  return r.firstHalfKmh + 2 * r.secondHalfKmh;
}

export interface Slot {
  time: string;
  cost: number;
  report: WindReport;
  hour: Hour;
}

/**
 * Every departure hour of `day` (Brussels date) between `fromHour` and `toHour`, rated, best first.
 * Rain makes an hour worse than any wind does.
 */
export function rateSlots(
  points: readonly LatLon[],
  speedKmh: number,
  grid: WeatherGrid,
  day: string,
  now: Date = new Date(),
  fromHour = 6,
  toHour = 19
): Slot[] {
  const slots: Slot[] = [];
  const rideMs = (lengthM(points) / 1000 / speedKmh) * 3_600_000;
  const hours = grid.hours[0] ?? [];
  for (const h of hours) {
    const start = new Date(h.time);
    if (start.getTime() < now.getTime() - 3_600_000) continue;
    const local = brusselsParts(start);
    if (local.date !== day || local.hour < fromHour || local.hour > toHour) continue;
    // A club ride leaves and comes home in daylight: no slot that starts or ends in the dark.
    if (h.isDay === false || hourAt(hours, new Date(start.getTime() + rideMs))?.isDay === false) continue;
    const report = analyseWind(points, (atM) => new Date(start.getTime() + (atM / 1000 / speedKmh) * 3_600_000), grid);
    if (!report) continue;
    const rain = (h.rainProb ?? 0) > 50 || (h.rainMm ?? 0) > 0.3 ? 15 : 0;
    slots.push({ time: h.time, cost: windCost(report) + rain, report, hour: h });
  }
  return slots.sort((a, b) => a.cost - b.cost);
}

export interface Kit {
  /** What the air feels like at riding speed, °C. */
  feelsC: number;
  label: string;
  items: string[];
  notes: string[];
}

/** What to wear on the bike for the weather of the departure hour, at `speedKmh`. */
export function kitFor(hour: Hour, speedKmh = 26): Kit {
  const temp = hour.tempC ?? 12;
  // Wind chill on a moving rider: the air speed is the riding speed plus a share of the wind.
  const air = speedKmh + hour.windKmh * 0.5;
  // The wind-chill formula holds up to 10 °C; above 20 °C moving air barely cools; blend in between.
  const chill = 13.12 + 0.6215 * temp - 11.37 * air ** 0.16 + 0.3965 * temp * air ** 0.16;
  const mild = temp - (air > 30 ? 1.5 : 0.5);
  const k = Math.min(1, Math.max(0, (temp - 10) / 10));
  const feels = chill * (1 - k) + mild * k;
  const items: string[] = [];
  let label: string;
  if (feels >= 22) {
    label = 'Tenue d’été';
    items.push('Maillot manches courtes', 'Cuissard court', 'Chaussettes légères', 'Crème solaire');
  } else if (feels >= 16) {
    label = 'Doux';
    items.push('Maillot manches courtes', 'Cuissard court', 'Sous-maillot fin', 'Gilet coupe-vent en poche');
  } else if (feels >= 11) {
    label = 'Frais';
    items.push('Maillot manches longues ou manchettes', 'Cuissard court et genouillères', 'Sous-maillot', 'Gilet coupe-vent', 'Gants fins');
  } else if (feels >= 6) {
    label = 'Froid';
    items.push('Maillot thermique manches longues', 'Veste coupe-vent', 'Collant long', 'Sous-maillot', 'Gants longs', 'Couvre-orteils', 'Bandeau');
  } else if (feels >= 0) {
    label = 'Hiver';
    items.push('Veste d’hiver', 'Sous-maillot thermique', 'Collant thermique', 'Gants d’hiver', 'Couvre-chaussures', 'Sous-casque', 'Tour de cou');
  } else {
    label = 'Gel';
    items.push('Veste grand froid', 'Deux sous-maillots', 'Collant thermique', 'Gants homard', 'Couvre-chaussures thermiques', 'Cagoule');
  }
  const notes: string[] = [];
  if ((hour.rainProb ?? 0) >= 50 || (hour.rainMm ?? 0) >= 0.3) {
    items.push('Veste de pluie', 'Garde-boue');
    notes.push(`Pluie probable${hour.rainProb !== null ? ` (${Math.round(hour.rainProb)} %)` : ''}.`);
  } else if ((hour.rainProb ?? 0) >= 25) {
    notes.push(`Risque d’averse (${Math.round(hour.rainProb ?? 0)} %) : une veste de pluie en poche.`);
  }
  if ((hour.gustKmh ?? 0) >= 50) notes.push(`Rafales jusqu’à ${Math.round(hour.gustKmh ?? 0)} km/h : pas de roues hautes.`);
  if (temp <= 2) notes.push('Risque de verglas sur les routes à l’ombre.');
  return { feelsC: Math.round(feels), label, items, notes };
}

/** Wind names of the club (« Sud-Ouest »), 16 points. */
const POINTS16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

/** "SO", "NNE": where a wind comes from, short. */
export function compassPoint(deg: number): string {
  return POINTS16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}
