import { describe, expect, it, vi } from 'vitest';
import type { LatLon } from '@/app/features/planner/lib/geo';
import { isOpenAt } from '@/app/features/planner/lib/opening-hours';
import { fetchStops, parseStops, stopTargets, stopsQuery, suggestStops, type StopCandidate } from '@/app/features/planner/lib/stops';
import { START } from './fixtures';

const north = (n: number, lon = START[1]): LatLon[] => Array.from({ length: n + 1 }, (_, i) => [START[0] + i * 0.001, lon] as LatLon);
const at = (h: number, m = 0): number => h * 60 + m;
const [SUN, MON, WED, SAT] = [0, 1, 3, 6];

describe('isOpenAt', () => {
  it('reads the days and hours of a Belgian bakery', () => {
    const hours = 'We-Sa 08:00-13:00,13:30-16:00; Su 07:30-13:00';
    expect(isOpenAt(hours, SUN, at(10))).toBe(true);
    expect(isOpenAt(hours, SUN, at(14))).toBe(false);
    expect(isOpenAt(hours, SAT, at(13, 15))).toBe(false);
    expect(isOpenAt(hours, WED, at(15))).toBe(true);
    expect(isOpenAt(hours, MON, at(10))).toBe(false);
  });

  it('lets a later rule replace an earlier one, wraps the week and passes midnight', () => {
    expect(isOpenAt('08:00-18:00; Su off', SUN, at(10))).toBe(false);
    expect(isOpenAt('08:00-18:00; Su off', MON, at(10))).toBe(true);
    expect(isOpenAt('Fr-Mo 10:00-18:00', SUN, at(11))).toBe(true);
    expect(isOpenAt('Fr  18:00-02:00', 5, at(23))).toBe(true);
    expect(isOpenAt('Mo-Sa 08:00-18:00; PH off', SAT, at(9))).toBe(true);
    expect(isOpenAt('24/7', SUN, at(3))).toBe(true);
  });

  it('says unknown rather than guess', () => {
    for (const hours of [null, '', 'sunrise-sunset', 'Apr-Oct: Mo-Fr 10:00-18:00', 'sur rendez-vous']) {
      expect(isOpenAt(hours, SUN, at(10))).toBeNull();
    }
  });
});

describe('parseStops', () => {
  const line = north(90);
  const el = (id: number, tags: Record<string, string>, lat = START[0] + 0.03, lon = START[1]) => ({ type: 'node', id, lat, lon, tags });

  it('sorts the places into water, food and coffee, along the line', () => {
    const stops = parseStops(
      [
        el(1, { shop: 'bakery', name: 'La Gourmandine', opening_hours: 'Su 07:30-13:00' }, START[0] + 0.05),
        el(2, { amenity: 'drinking_water' }, START[0] + 0.01),
        { type: 'way', id: 3, center: { lat: START[0] + 0.07, lon: START[1] }, tags: { amenity: 'cafe', name: 'Le 6 heures' } },
        el(4, { amenity: 'fuel', brand: 'Q8' }),
      ],
      line
    );
    expect(stops.map((s) => [s.id, s.kind, s.name])).toEqual([
      ['node/2', 'eau', 'Eau potable'],
      ['node/4', 'ravito', 'Q8'],
      ['node/1', 'ravito', 'La Gourmandine'],
      ['way/3', 'cafe', 'Le 6 heures'],
    ]);
    expect(stops[2].hours).toBe('Su 07:30-13:00');
  });

  it('leaves out private taps, undrinkable water, far places and doubles', () => {
    const stops = parseStops(
      [
        el(1, { amenity: 'drinking_water', access: 'private' }),
        el(2, { amenity: 'drinking_water', drinking_water: 'no' }),
        el(3, { amenity: 'cafe', name: 'Trop loin' }, START[0] + 0.03, START[1] + 0.02),
        el(4, { shop: 'supermarket', name: 'Delhaize' }),
        el(5, { shop: 'supermarket', name: 'Delhaize' }, START[0] + 0.0302),
        el(6, { highway: 'bus_stop' }),
      ],
      line
    );
    expect(stops.map((s) => s.id)).toEqual(['node/4']);
  });
});

describe('suggestStops', () => {
  const stop = (id: string, kind: StopCandidate['kind'], km: number, extra: Partial<StopCandidate> = {}): StopCandidate => ({
    id, kind, name: id, type: 'Café', lat: 0, lon: 0, atM: km * 1000, offM: 20, hours: null, ...extra,
  });
  // Sunday 20 December 2026, 9 h in Brussels, 25 km/h: km 50 at 11 h.
  const ride = { lengthM: 90_000, depart: '2026-12-20T08:00:00.000Z', speedKmh: 25 };

  it('picks an open café near the middle of the ride and never a closed one', () => {
    const all = suggestStops(
      [
        stop('ferme', 'cafe', 50, { hours: 'We 14:00-18:00; Fr 18:00-23:00' }),
        stop('ouvert', 'cafe', 46, { hours: 'Su 09:00-13:00' }),
        stop('inconnu', 'cafe', 47),
      ],
      ride
    );
    expect(all.filter((s) => s.picked).map((s) => s.id)).toEqual(['ouvert']);
    expect(all.map((s) => s.open)).toEqual([false, true, null]);
  });

  it('chooses again for another departure without a new search', () => {
    const cafe = stop('ouvert', 'cafe', 46, { hours: 'Su 09:00-13:00' });
    expect(suggestStops([cafe], { ...ride, depart: '2026-12-20T13:00:00.000Z' })[0].picked).toBe(false);
  });

  it('does not propose a place already on the route, nor a second coffee beside the first', () => {
    const cafes = [stop('a', 'cafe', 46, { lat: 50.6, lon: 4.6 }), stop('b', 'cafe', 48, { lat: 50.7, lon: 4.7 })];
    // Read back from a GPX: another id, same place.
    const placed = [{ id: 'gpx-1', kind: 'cafe' as const, name: 'a', lat: 50.60001, lon: 4.6, atM: 46_000, offM: 20 }];
    const all = suggestStops(cafes, ride, placed);
    expect(all.map((s) => [s.id, s.picked])).toEqual([['b', false]]);
    expect(suggestStops(cafes, ride, [{ ...placed[0], kind: 'eau' }])).toHaveLength(2);
  });

  it('spreads water and food, and asks for nothing on a short ride', () => {
    expect(stopTargets(15)).toEqual([]);
    const targets = stopTargets(100);
    expect(targets.filter((t) => t.kind === 'eau').map((t) => t.atKm)).toEqual([25, 50, 75]);
    expect(targets.filter((t) => t.kind === 'ravito')).toHaveLength(2);
    expect(stopTargets(150).filter((t) => t.kind === 'cafe')).toHaveLength(2);
  });
});

describe('fetchStops', () => {
  const answer = { elements: [{ type: 'node', id: 9, lat: START[0] + 0.03, lon: START[1], tags: { amenity: 'cafe', name: 'Chez Léa' } }] };

  it('goes to the next server when one is busy, then answers from memory', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>busy</html>', { status: 200 }))
      .mockResolvedValueOnce(new Response('', { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(answer)));
    const line = north(90);
    expect((await fetchStops(line, fetcher as unknown as typeof fetch)).map((s) => s.name)).toEqual(['Chez Léa']);
    expect(new Set(fetcher.mock.calls.map((c) => c[0])).size).toBe(3);
    await fetchStops(line, fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('refuses an answer cut short, and fails when no server answers', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ elements: [], remark: 'runtime error: Query timed out' })));
    await expect(fetchStops(north(80), fetcher as unknown as typeof fetch)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('keeps the request small on a dense line', () => {
    const wavy = Array.from({ length: 6000 }, (_, i) => [START[0] + i * 0.0001, START[1] + Math.sin(i / 15) * 0.004] as LatLon);
    expect(stopsQuery(wavy).length).toBeLessThan(15_000);
  });
});
