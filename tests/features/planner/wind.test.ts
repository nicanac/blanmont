import { describe, expect, it, vi } from 'vitest';
import {
  analyseWind,
  compassPoint,
  fetchWeatherGrid,
  hourAt,
  hoursOf,
  kitFor,
  quarterOf,
  rateSlots,
  weatherPlaces,
  windCost,
} from '@/app/features/planner/lib/wind';
import { windNotes } from '@/app/features/planner/lib/plan';
import { cumulativeM, type LatLon } from '@/app/features/planner/lib/geo';
import { grid, hours, openMeteoHourly, outAndBack, START } from './fixtures';

const DEPART = new Date('2026-12-19T12:00:00Z');
const at = (speedKmh: number) => (m: number) => new Date(DEPART.getTime() + (m / 1000 / speedKmh) * 3_600_000);

describe('the side the wind hits the riders', () => {
  it('tells face, back, left and right with the route sheet limits', () => {
    expect(quarterOf(0, 0)).toBe('face');
    expect(quarterOf(0, 40)).toBe('face');
    expect(quarterOf(0, 180)).toBe('dos');
    expect(quarterOf(0, 90)).toBe('droite'); // heading north, wind from the east
    expect(quarterOf(0, 270)).toBe('gauche');
    expect(quarterOf(90, 0)).toBe('gauche'); // heading east, wind from the north
  });

  it('names the wind the club way', () => {
    expect(compassPoint(225)).toBe('SO');
    expect(compassPoint(-90)).toBe('O');
    expect(compassPoint(22.5)).toBe('NNE');
  });
});

describe('analyseWind', () => {
  it('reads an out-and-back into a north wind: face out, back home', () => {
    const line = outAndBack(90);
    const report = analyseWind(line, at(26), grid(hours('2026-12-19T00:00:00Z', 48)));
    expect(report).not.toBeNull();
    expect(report!.shares.face).toBeCloseTo(0.5, 1);
    expect(report!.shares.dos).toBeCloseTo(0.5, 1);
    expect(report!.shares.gauche + report!.shares.droite).toBeLessThan(0.01);
    expect(report!.firstHalfKmh).toBeCloseTo(20, 0);
    expect(report!.secondHalfKmh).toBeCloseTo(-20, 0);
    expect(report!.meanFrom).toBe(0);
    expect(report!.stretches.map((s) => s.quarter)).toEqual(['face', 'dos']);
    expect(report!.stretches[0].from).toBe(0);
    expect(report!.stretches[1].to).toBe(line.length - 1);
    // ridden the other way, the hard part comes on the way home
    const back = analyseWind([...line].reverse(), at(26), grid(hours('2026-12-19T00:00:00Z', 48, { windFrom: 180 })));
    expect(windCost(back!)).toBeGreaterThan(windCost(report!));
  });

  it('splits a side wind by the hand it comes from', () => {
    const report = analyseWind(outAndBack(90), at(26), grid(hours('2026-12-19T00:00:00Z', 48, { windFrom: 90 })));
    expect(report!.shares.droite).toBeCloseTo(0.5, 1);
    expect(report!.shares.gauche).toBeCloseTo(0.5, 1);
  });

  it('follows the wind turning during the ride', () => {
    // north wind until 14:00 UTC, south wind after: the riders get it in the face most of both ways
    const hs = hours('2026-12-19T00:00:00Z', 48, {}, (h, i) => (i >= 14 ? { ...h, windFrom: 180 } : h));
    const report = analyseWind(outAndBack(400), at(26), grid(hs));
    expect(report!.shares.face).toBeGreaterThan(0.8);
  });

  it('gives nothing without weather or a line', () => {
    expect(analyseWind([START], at(26), grid(hours('2026-12-19T00:00:00Z', 48)))).toBeNull();
    expect(analyseWind(outAndBack(10), at(26), grid([]))).toBeNull();
  });
});

describe('best hours and kit', () => {
  it('rates the departure hours of the day, best first, rain counting against', () => {
    // wind from the north in the morning, from the south in the afternoon; rain at 15:00 Brussels
    const hs = hours('2026-12-18T23:00:00Z', 30, {}, (h, i) => {
      const local = i; // 0 = midnight Brussels
      return { ...h, windFrom: local < 12 ? 0 : 180, rainProb: local === 15 ? 80 : 0 };
    });
    const slots = rateSlots(outAndBack(90), 26, grid(hs), '2026-12-19', new Date('2026-12-18T20:00:00Z'));
    expect(slots.length).toBe(14); // 6 h to 19 h
    for (let i = 1; i < slots.length; i++) expect(slots[i].cost).toBeGreaterThanOrEqual(slots[i - 1].cost);
    // a morning start rides out into the north wind and comes home with it
    expect(new Date(slots[0].time).getUTCHours()).toBeLessThan(11);
    expect(slots[slots.length - 1].hour.rainProb).toBe(80);
  });

  it('only proposes departures that leave and come home in daylight', () => {
    // 19 December in Brussels: light from about 08:45 to 16:40 local (07–15 h UTC here).
    const hs = hours('2026-12-19T00:00:00Z', 30, {}, (h) => {
      const utc = new Date(h.time).getUTCHours();
      return { ...h, isDay: utc >= 8 && utc <= 15 };
    });
    // ~20 km at 26 km/h: about 47 min on the road.
    const slots = rateSlots(outAndBack(90), 26, grid(hs), '2026-12-19', new Date('2026-12-18T20:00:00Z'));
    const local = slots.map((s) => new Date(s.time).getUTCHours() + 1).sort((a, b) => a - b);
    // 16 h still counts: home at 16 h 47, inside the last daylight hour; 17 h would end in the dark.
    expect(local).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
  });

  it('dresses the rider for the air at riding speed', () => {
    const [summer] = hours('2026-07-04T07:00:00Z', 1, { tempC: 25, windKmh: 10 });
    expect(kitFor(summer).label).toBe('Tenue d’été');
    const [cold] = hours('2026-12-19T12:00:00Z', 1, { tempC: 8, windKmh: 10, rainProb: 70, gustKmh: 55 });
    const kit = kitFor(cold);
    expect(kit.label).toBe('Hiver');
    expect(kit.items).toContain('Veste de pluie');
    expect(kit.notes.join(' ')).toMatch(/Pluie probable \(70 %\)/);
    expect(kit.notes.join(' ')).toMatch(/Rafales jusqu’à 55 km\/h/);
  });

  it('warns the captains about echelons and a hard way home', () => {
    const shares = { face: 0.1, gauche: 0.3, droite: 0.2, dos: 0.4 };
    const notes = windNotes({ shares, meanHeadKmh: 3, firstHalfKmh: -5, secondHalfKmh: 12, meanWindKmh: 30, meanFrom: 240, stretches: [] });
    expect(notes[0]).toMatch(/bordures probables/);
    expect(notes[1]).toMatch(/Retour vent de face \(12 km\/h/);
    expect(windNotes(null)).toEqual([]);
  });
});

describe('Open-Meteo', () => {
  it('reads an hourly block, skipping hours without wind', () => {
    const hs = hours('2026-12-19T00:00:00Z', 3);
    const block = openMeteoHourly(hs);
    block.wind_speed_10m[1] = null as unknown as number;
    const read = hoursOf(block);
    expect(read).toHaveLength(2);
    expect(read[0]).toMatchObject({ time: '2026-12-19T00:00:00Z', windKmh: 20, windFrom: 0, tempC: 8 });
    expect(hourAt(read, new Date('2026-12-19T02:10:00Z'))?.time).toBe('2026-12-19T02:00:00Z');
    expect(hourAt(read, new Date('2026-12-20T12:00:00Z'))).toBeNull();
  });

  it('asks every place in one request and keeps their hours apart', async () => {
    const a = hours('2026-12-19T00:00:00Z', 48);
    const b = hours('2026-12-19T00:00:00Z', 48, { windFrom: 270 });
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ hourly: openMeteoHourly(a) }, { hourly: openMeteoHourly(b) }] });
    const places: LatLon[] = [START, [50.7, 4.64]];
    const g = await fetchWeatherGrid(places, DEPART, fetcher as unknown as typeof fetch);
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.searchParams.get('latitude')).toBe('50.623,50.700');
    expect(url.searchParams.get('timezone')).toBe('UTC');
    expect(url.searchParams.get('start_date')).toBe('2026-12-19');
    expect(url.searchParams.get('end_date')).toBe('2026-12-21');
    expect(g.hours[1][0].windFrom).toBe(270);
  });

  it('says why there is no forecast', async () => {
    const down = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(fetchWeatherGrid([START], DEPART, down as unknown as typeof fetch)).rejects.toThrow('le service météo a répondu 503');
  });

  it('asks the start, then one place every 20 km, eight at most', () => {
    const long = outAndBack(900); // 200 km
    const places = weatherPlaces(long, cumulativeM(long));
    expect(places[0]).toEqual(long[0]);
    expect(places.length).toBeLessThanOrEqual(8);
    expect(places.length).toBeGreaterThanOrEqual(7);
    expect(weatherPlaces(outAndBack(50), cumulativeM(outAndBack(50)))).toHaveLength(1);
  });
});
