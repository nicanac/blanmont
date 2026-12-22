import { describe, expect, it, vi } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import { legFromRequest, planFromRequest } from '@/app/features/planner/lib/plan-input';
import { planPoints } from '@/app/features/planner/lib/plan';
import { gpxFileName, keyPointsFromGpx, lineFromGpx, toGpx } from '@/app/features/planner/lib/gpx';
import { parseGpx } from '@/app/lib/gpx-parse';
import { brouterRoute, brouterWebLink } from '@/app/features/planner/lib/routing';
import { hours, openMeteoHourly, outAndBack, START } from './fixtures';

const NOW = new Date('2026-12-16T10:00:00Z');
const weather = hours('2026-12-18T12:00:00Z', 72);

/** A fake network: BRouter answers the out-and-back, Open-Meteo a steady north wind. */
function network(opts: { brouter?: Response | (() => Response); meteo?: () => Response } = {}) {
  const line = outAndBack(90);
  return vi.fn(async (input: URL | string) => {
    const url = new URL(String(input));
    if (url.hostname === 'brouter.de') {
      if (opts.brouter) return typeof opts.brouter === 'function' ? opts.brouter() : opts.brouter;
      return new Response(
        JSON.stringify({
          features: [
            {
              geometry: { coordinates: line.map(([lat, lon], i) => [lon, lat, 100 + (i < 91 ? i / 2 : (181 - i) / 2)]) },
              properties: { 'track-length': '20123', 'filtered ascend': '61' },
            },
          ],
        })
      );
    }
    if (opts.meteo) return opts.meteo();
    return new Response(JSON.stringify({ hourly: openMeteoHourly(weather) }));
  });
}

const request = (line: unknown, extra: Record<string, unknown> = {}) => ({ date: '2026-12-19', time: '13:00', speedKmh: 26, line, ...extra });

describe('legFromRequest', () => {
  it('routes the points around an edited one and says why when it cannot', async () => {
    const ok = await legFromRequest({ waypoints: [START, [50.7, 4.7]] }, network() as unknown as typeof fetch);
    expect(ok).toMatchObject({ ok: true });
    if (ok.ok) expect(ok.ele).toHaveLength(ok.points.length);
    const refused = network({ brouter: new Response('to-position not mapped', { status: 400 }) });
    expect(await legFromRequest({ waypoints: [START, [0, 0]] }, refused as unknown as typeof fetch)).toMatchObject({
      ok: false,
      error: expect.stringContaining('not mapped'),
    });
    expect(await legFromRequest({ waypoints: [START] })).toEqual({ ok: false, error: 'Demande invalide.' });
  });
});

describe('planFromRequest', () => {
  it('routes the clicked points and reads the wind for a Brussels departure', async () => {
    const fetcher = network();
    const res = await planFromRequest(
      request({ kind: 'waypoints', waypoints: [START, [START[0] + 0.09, START[1]], START], profile: 'gravel' }),
      { fetcher: fetcher as unknown as typeof fetch, now: NOW }
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { plan } = res;
    const brouterUrl = new URL(String(fetcher.mock.calls[0][0]));
    expect(brouterUrl.searchParams.get('profile')).toBe('gravel');
    expect(brouterUrl.searchParams.get('lonlats')?.split('|')).toHaveLength(3);
    expect(plan.depart).toBe('2026-12-19T12:00:00.000Z');
    expect(plan.lengthM).toBe(20123);
    expect(plan.ascentM).toBe(61);
    expect(plan.durationS).toBe(Math.round((20.123 / 26) * 3600));
    expect(planPoints(plan)).toHaveLength(181);
    expect(plan.ele).toHaveLength(181);
    expect(plan.wind?.shares.face).toBeCloseTo(0.5, 1);
    expect(plan.reverse).not.toBeNull();
    expect(plan.weather?.windFrom).toBe(0);
    expect(plan.kit?.items.length).toBeGreaterThan(0);
    expect(plan.slots.length).toBeGreaterThan(0);
    expect(plan.weatherError).toBeNull();
  });

  it('takes a given line as it is and sums its climb from the elevations', async () => {
    const line = outAndBack(90);
    const ele = line.map((_, i) => 100 + (i < 91 ? i : 181 - i));
    const res = await planFromRequest(request({ kind: 'polyline', polyline: polylineCodec.encode(line), ele }), {
      fetcher: network() as unknown as typeof fetch,
      now: NOW,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.lengthM).toBeGreaterThan(19_900);
    expect(res.plan.ascentM).toBeGreaterThan(80);
    expect(res.plan.ascentM).toBeLessThan(95);
  });

  it('keeps the catalogue climb of a trace when it is given', async () => {
    const res = await planFromRequest(
      request({ kind: 'polyline', polyline: polylineCodec.encode(outAndBack(20)), ele: null, ascentM: 640 }),
      { fetcher: network() as unknown as typeof fetch, now: NOW }
    );
    expect(res.ok && res.plan.ascentM).toBe(640);
  });

  it('still plans the route when the weather service fails', async () => {
    const res = await planFromRequest(request({ kind: 'polyline', polyline: polylineCodec.encode(outAndBack(20)) }), {
      fetcher: network({ meteo: () => new Response('down', { status: 502 }) }) as unknown as typeof fetch,
      now: NOW,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.wind).toBeNull();
    expect(res.plan.kit).toBeNull();
    expect(res.plan.weatherError).toBe('le service météo a répondu 502');
  });

  it('says in French why it cannot plan', async () => {
    const fetcher = network({ brouter: () => new Response('from-position not mapped in existing datafile', { status: 400 }) });
    const deps = { fetcher: fetcher as unknown as typeof fetch, now: NOW };
    const refused = await planFromRequest(request({ kind: 'waypoints', waypoints: [START, [50.7, 4.6]] }), deps);
    expect(refused).toEqual({
      ok: false,
      error: 'Itinéraire impossible : le calculateur d’itinéraire a refusé ce parcours : from-position not mapped in existing datafile.',
    });
    expect(await planFromRequest(request({ kind: 'waypoints', waypoints: [START] }), deps)).toEqual({ ok: false, error: 'Placez au moins deux points.' });
    expect(await planFromRequest(request({ kind: 'waypoints', waypoints: [START, START] }, { date: '2027-01-15' }), deps)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/15 jours en avant/),
    });
    expect(await planFromRequest(request({ kind: 'waypoints', waypoints: [START, START] }, { date: '2026-11-01' }), deps)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/7 jours en arrière/),
    });
    expect(await planFromRequest(request({ kind: 'waypoints', waypoints: [START, START] }, { speedKmh: 80 }), deps)).toEqual({
      ok: false,
      error: 'Vitesse entre 10 et 45 km/h.',
    });
    expect(await planFromRequest('nope', deps)).toMatchObject({ ok: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('BRouter and GPX', () => {
  it('drops elevations the router did not give for every point', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ features: [{ geometry: { coordinates: [[4.6, 50.6, 100], [4.61, 50.61]] }, properties: {} }] }))
    );
    const route = await brouterRoute([START, [50.61, 4.61]], 'unknown', fetcher as unknown as typeof fetch);
    expect(route.ele).toBeNull();
    expect(route.ascentM).toBeNull();
    expect(new URL(String(fetcher.mock.calls[0][0])).searchParams.get('profile')).toBe('fastbike-lowtraffic');
  });

  it('asks once more when the router is busy, then says so in French', async () => {
    vi.useFakeTimers();
    try {
      const busy = (): Response => new Response('operation killed by thread-priority-watchdog after 0 seconds', { status: 400 });
      const good = new Response(JSON.stringify({ features: [{ geometry: { coordinates: [[4.6, 50.6], [4.61, 50.61]] }, properties: {} }] }));
      const back = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(good);
      const route = brouterRoute([START, [50.61, 4.61]], 'gravel', back as unknown as typeof fetch);
      await vi.runAllTimersAsync();
      expect((await route).points).toHaveLength(2);

      const down = vi.fn().mockImplementation(async () => busy());
      const failed = expect(brouterRoute([START, [50.61, 4.61]], 'gravel', down as unknown as typeof fetch)).rejects.toThrow(/surchargé/);
      await vi.runAllTimersAsync();
      await failed;
      expect(down).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('links to brouter-web for a fine-tuning by hand', () => {
    expect(brouterWebLink([START, [50.7, 4.6]], 'gravel')).toBe(
      'https://brouter.de/brouter-web/#map=12/50.7000/4.6000/standard&lonlats=4.64223,50.62302;4.60000,50.70000&profile=gravel'
    );
  });

  it('reads the first track of a GPX and writes the plan back as one', () => {
    const line = lineFromGpx({ name: ' Boucle ', lines: [[[4.64, 50.62, 101], [4.65, 50.63, 110]]] });
    expect(line).toEqual({ name: 'Boucle', points: [[50.62, 4.64], [50.63, 4.65]], ele: [101, 110] });
    expect(lineFromGpx({ lines: [[[4.64, 50.62]]] })).toBeNull();
    const gpx = toGpx('Côte & <Mazuis>', line!.points, line!.ele);
    expect(gpx).toContain('<name>Côte &amp; &lt;Mazuis&gt;</name>');
    expect(gpx).toContain('<trkpt lat="50.620000" lon="4.640000"><ele>101.0</ele></trkpt>');
    expect(gpxFileName('Boucle des Mazuis — 72 km')).toBe('boucle-des-mazuis-72-km.gpx');
    expect(gpxFileName('***')).toBe('parcours.gpx');
  });

  it('gives the stops back when the exported file is loaded again', () => {
    const stops = [
      { id: 'a', kind: 'cafe' as const, name: 'Chez Léon & fils', lat: 50.621, lon: 4.641 },
      { id: 'b', kind: 'eau' as const, name: 'Point d’eau', lat: 50.622, lon: 4.642 },
    ];
    const parsed = parseGpx(toGpx('Boucle', [[50.62, 4.64], [50.63, 4.65]], null, stops));
    let n = 0;
    expect(keyPointsFromGpx(parsed, () => ['a', 'b'][n++])).toEqual(stops);
    expect(parsed?.lines).toHaveLength(1);
  });

  it('keeps the waypoints of another tool, and reads their kind from the symbol when it is known', () => {
    const wpt = '<wpt lat="50.6" lon="4.6"><sym>drinking water</sym></wpt><wpt lat="50.7" lon="4.7"><name>Barrage</name></wpt>';
    const parsed = parseGpx(`<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${wpt}</gpx>`);
    expect(keyPointsFromGpx(parsed, () => 'x').map((k) => [k.kind, k.name])).toEqual([
      ['eau', 'Point d’eau'],
      ['autre', 'Barrage'],
    ]);
    expect(keyPointsFromGpx(null, () => 'x')).toEqual([]);
  });
});
