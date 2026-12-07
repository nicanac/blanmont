import { describe, it, expect } from 'vitest';
import type { HourlySeries } from '@/app/lib/weather';
import type { CatalogTraceOption } from '@/app/lib/event-trace';
import {
  angleBetween,
  distanceRange,
  rideWindFrom,
  rideWindowHours,
  suggestTraces,
  windAdvice,
  windFit,
  windLabel,
  type RideWind,
} from '@/app/lib/ride-wind';

/** Two days of hourly forecast (12–13 Dec 2026); `wind(hourIndex)` gives speed and direction. */
function forecast(wind: (i: number) => [speed: number, dir: number]): HourlySeries {
  const time = Array.from({ length: 48 }, (_, i) => {
    const day = i < 24 ? '2026-12-12' : '2026-12-13';
    return `${day}T${String(i % 24).padStart(2, '0')}:00`;
  });
  const fill = <T,>(f: (i: number) => T): T[] => time.map((_, i) => f(i));
  return {
    time,
    temperature_2m: fill(() => 8),
    apparent_temperature: fill(() => 6),
    precipitation_probability: fill(() => 10),
    precipitation: fill(() => 0),
    weather_code: fill(() => 3),
    wind_speed_10m: fill((i) => wind(i)[0]),
    wind_direction_10m: fill((i) => wind(i)[1]),
    wind_gusts_10m: fill((i) => wind(i)[0] * 1.8),
    uv_index: fill(() => 1),
    is_day: fill(() => 1),
  };
}

const ride = (w: Partial<RideWind>): RideWind => ({
  fromDeg: 225,
  speedKmh: 25,
  gustsKmh: 45,
  startFromDeg: 225,
  endFromDeg: 225,
  turnDeg: 0,
  steadiness: 1,
  startHour: 9,
  endHour: 12,
  ...w,
});

const trace = (id: string, bearing: number | null, distance: number): CatalogTraceOption => ({
  id,
  name: id,
  distance,
  link: `https://f.io/${id}.gpx`,
  ...(bearing === null ? {} : { direction: { code: 'X', bearing } }),
});

describe('ride wind (trace linker wind advice)', () => {
  it('measures angles the short way round', () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(90, 270)).toBe(180);
    expect(angleBetween(225, 225)).toBe(0);
  });

  it('reads the announced distances and sizes the ride window from the longest', () => {
    expect(distanceRange('70-90')).toEqual([70, 90]);
    expect(distanceRange('60 / 85 / 110 km')).toEqual([60, 110]);
    expect(distanceRange('')).toBeNull();
    expect(rideWindowHours('70-90')).toBe(4);
    expect(rideWindowHours('40')).toBe(2);
    expect(rideWindowHours('200')).toBe(6);
    expect(rideWindowHours(undefined)).toBe(3);
  });

  it('averages the wind over the ride window, from the departure hour', () => {
    // South-west all morning, north-east at night: only the window counts.
    const hourly = forecast((i) => (i % 24 >= 8 && i % 24 <= 12 ? [24, 225] : [10, 45]));
    const wind = rideWindFrom(hourly, '2026-12-12', '8h30', 4);
    expect(wind).toMatchObject({ fromDeg: 225, speedKmh: 24, gustsKmh: 43, startHour: 8, endHour: 12, turnDeg: 0 });
    expect('reason' in wind ? 1 : (wind as RideWind).steadiness).toBeCloseTo(1);
  });

  it('follows a wind that turns during the ride', () => {
    // 8h: south (180°), then 15° more every hour → 240° at 12h.
    const hourly = forecast((i) => [20, 180 + Math.max(0, (i % 24) - 8) * 15]);
    const wind = rideWindFrom(hourly, '2026-12-12', '8h', 4) as RideWind;
    expect(wind.startFromDeg).toBe(180);
    expect(wind.endFromDeg).toBe(240);
    expect(wind.turnDeg).toBe(60);
    expect(wind.fromDeg).toBe(210);
  });

  it('weights a strong wind over a light one', () => {
    const hourly = forecast((i) => (i % 24 === 9 ? [30, 270] : [5, 90]));
    const wind = rideWindFrom(hourly, '2026-12-12', '9h', 1) as RideWind;
    expect(wind.fromDeg).toBe(270);
  });

  it('says why there is no wind: beyond the forecast, already past, or no data', () => {
    const hourly = forecast(() => [20, 225]);
    expect(rideWindFrom(hourly, '2026-12-30', '9h')).toEqual({ reason: 'beyond' });
    expect(rideWindFrom(hourly, '2026-12-01', '9h')).toEqual({ reason: 'past' });
    expect(rideWindFrom({ ...hourly, wind_direction_10m: undefined }, '2026-12-12', '9h')).toEqual({ reason: 'missing' });
    expect(rideWindFrom(null, '2026-12-12', '9h')).toEqual({ reason: 'missing' });
  });

  it('advises heading out into a steady wind, nothing when it is light or changing', () => {
    expect(windAdvice(ride({ fromDeg: 225 }))).toEqual({
      kind: 'head-out',
      heading: { code: 'SO', bearing: 225, label: 'Sud-Ouest' },
    });
    expect(windAdvice(ride({ speedKmh: 8 }))).toEqual({ kind: 'calm' });
    expect(windAdvice(ride({ steadiness: 0.3 }))).toEqual({ kind: 'variable' });
  });

  it('tells how a way out sits with the wind', () => {
    expect(windFit(225, 240)).toBe('face');
    expect(windFit(45, 225)).toBe('dos');
    expect(windFit(135, 225)).toBe('cote');
  });

  it('suggests the traces heading into the wind, closest first, within the announced distances', () => {
    const traces = [
      trace('south-west', 225, 85),
      trace('west', 270, 80),
      trace('south', 180, 75),
      trace('north-east', 45, 85),
      trace('far-south-west', 225, 154),
      trace('unknown', null, 80),
    ];
    const ids = suggestTraces(traces, ride({ fromDeg: 225 }), '70-90').map((s) => s.trace.id);
    expect(ids).toEqual(['south-west', 'west', 'south']);
  });

  it('offers any length when no trace of the announced distances fits the wind', () => {
    const traces = [trace('short-north', 0, 80), trace('long-south-west', 225, 154)];
    expect(suggestTraces(traces, ride({}), '70-90').map((s) => s.trace.id)).toEqual(['long-south-west']);
  });

  it('names the wind in French', () => {
    expect(windLabel(225)).toBe('Sud-Ouest');
    expect(windLabel(268)).toBe('Ouest');
  });
});
