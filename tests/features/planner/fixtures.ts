import type { LatLon } from '@/app/features/planner/lib/geo';
import type { Hour, WeatherGrid } from '@/app/features/planner/lib/wind';

/** Place de la Féchère. */
export const START: LatLon = [50.62302, 4.64223];

/** Due north from the Place for `steps` × 111 m, then the same way back south. */
export function outAndBack(steps = 90): LatLon[] {
  const out: LatLon[] = [];
  for (let i = 0; i <= steps; i++) out.push([START[0] + i * 0.001, START[1]]);
  for (let i = steps - 1; i >= 0; i--) out.push([START[0] + i * 0.001, START[1]]);
  return out;
}

/** Hourly weather (UTC hours) from `fromIso` for `count` hours, every hour alike unless `at` changes it. */
export function hours(fromIso: string, count: number, base: Partial<Hour> = {}, at?: (h: Hour, i: number) => Hour): Hour[] {
  const t0 = Date.parse(fromIso);
  return Array.from({ length: count }, (_, i) => {
    const h: Hour = {
      time: new Date(t0 + i * 3_600_000).toISOString().replace('.000Z', 'Z'),
      windKmh: 20,
      windFrom: 0,
      gustKmh: 30,
      tempC: 8,
      rainProb: 0,
      rainMm: 0,
      isDay: null,
      ...base,
    };
    return at ? at(h, i) : h;
  });
}

/** One weather place with the given hours. */
export function grid(hs: Hour[], place: LatLon = START): WeatherGrid {
  return { places: [place], hours: [hs] };
}

/** An Open-Meteo `hourly` block (UTC, no seconds) for the given hours. */
export function openMeteoHourly(hs: Hour[]) {
  return {
    time: hs.map((h) => h.time.slice(0, 16)),
    wind_speed_10m: hs.map((h) => h.windKmh),
    wind_direction_10m: hs.map((h) => h.windFrom),
    wind_gusts_10m: hs.map((h) => h.gustKmh),
    temperature_2m: hs.map((h) => h.tempC),
    precipitation_probability: hs.map((h) => h.rainProb),
    precipitation: hs.map((h) => h.rainMm),
    is_day: hs.map((h) => (h.isDay === null ? null : h.isDay ? 1 : 0)),
  };
}
