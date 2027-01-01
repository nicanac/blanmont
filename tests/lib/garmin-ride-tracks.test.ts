import { afterEach, describe, expect, it, vi } from 'vitest';
import { clubSegment, garminRideTracks, metres, type LatLon } from '@/app/lib/garmin-ride-tracks';

const PLACE: LatLon = [50.62302, 4.64223];
const KM_LAT = 1 / 110.574;
const KM_LON = 1 / (111.32 * Math.cos((PLACE[0] * Math.PI) / 180));

/** A point `east` and `north` km from the Place. */
const at = (east: number, north: number): LatLon => [PLACE[0] + north * KM_LAT, PLACE[1] + east * KM_LON];

/** Straight line of points every ~100 m from a to b. */
function line(a: LatLon, b: LatLon): LatLon[] {
  const n = Math.max(2, Math.ceil(metres(a, b) / 100));
  return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)] as LatLon);
}

/**
 * Home 14 km west → the Place → a square club loop of `loopKm` back to the Place → home.
 * Timestamps come from `seconds` (30 km/h).
 */
function day(loopKm: number): LatLon[] {
  const home = at(-14, 0);
  const side = loopKm / 4;
  const loop = [at(0, 0), at(0, side), at(side, side), at(side, 0), at(0, 0)];
  const pts: LatLon[] = [...line(home, at(0, 0))];
  for (let i = 1; i < loop.length; i++) pts.push(...line(loop[i - 1], loop[i]).slice(1));
  pts.push(...line(at(0, 0), home).slice(1));
  return pts;
}

function seconds(points: LatLon[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + metres(points[i - 1], points[i]) / (30 / 3.6));
  return out;
}

describe('clubSegment', () => {
  it('keeps the club loop from the Place back to the Place, never the way from home', () => {
    const pts = day(80);
    // 14 km at 30 km/h = 28 min: leaving home at 12:30 reaches the Place at 12:58 (13h departure).
    const seg = clubSegment(pts, seconds(pts), '2026-11-14T12:30:00', 80)!;
    expect(seg).not.toBeNull();
    expect(metres(seg[0], PLACE)).toBeLessThan(400);
    expect(metres(seg.at(-1)!, PLACE)).toBeLessThan(400);
    let km = 0;
    for (let i = 1; i < seg.length; i++) km += metres(seg[i - 1], seg[i]) / 1000;
    expect(km).toBeGreaterThan(75);
    expect(km).toBeLessThan(85);
    const home = pts[0];
    for (const p of seg) expect(metres(p, home)).toBeGreaterThan(4000);
  });

  it('skips a ride that passes the Place outside any club departure', () => {
    const pts = day(80);
    // At the Place around 10:58: no club ride leaves then.
    expect(clubSegment(pts, seconds(pts), '2026-11-14T10:30:00', 80)).toBeNull();
  });

  it('skips a ride that never comes to the Place', () => {
    const pts = line(at(-14, 0), at(-14, 40));
    expect(clubSegment(pts, seconds(pts), '2026-11-14T12:30:00', 80)).toBeNull();
  });

  it('stops at the day distance when the rider does not come back to the Place', () => {
    const pts = [...line(at(-14, 0), at(0, 0)), ...line(at(0, 0), at(0, 120)).slice(1)];
    const seg = clubSegment(pts, seconds(pts), '2026-11-14T12:30:00', 80)!;
    let km = 0;
    for (let i = 1; i < seg.length; i++) km += metres(seg[i - 1], seg[i]) / 1000;
    expect(km).toBeLessThanOrEqual(88.5);
    expect(km).toBeGreaterThan(80);
  });

  it('cuts the segment when it heads to the start of the activity', () => {
    // Loop goes west toward home: the segment must stop 4 km before home and then be too short.
    const home = at(-14, 0);
    const pts = [...line(home, at(0, 0)), ...line(at(0, 0), at(-11, 0)).slice(1), ...line(at(-11, 0), at(-11, 30)).slice(1)];
    const seg = clubSegment(pts, seconds(pts), '2026-11-14T12:30:00', 30);
    if (seg) for (const p of seg) expect(metres(p, home)).toBeGreaterThan(4000);
    expect(seg).toBeNull();
  });

  it('refuses missing timestamps', () => {
    const pts = day(80);
    expect(clubSegment(pts, null, '2026-11-14T12:30:00', 80)).toBeNull();
  });
});

describe('garminRideTracks', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('asks for every ride in small groups, so that each answer stays under the 2 MB cache limit', async () => {
    vi.stubEnv('GARMIN_API_TOKEN', 'test');
    const rides = Array.from({ length: 30 }, (_, i) => ({
      isoDate: new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10),
      distance: 60,
    }));
    const groups: string[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const ids = new URL(url).searchParams.get('ids');
      if (ids) groups.push(ids.split(','));
      const data = ids
        ? []
        : rides.map((r, i) => ({ activity_id: i + 1, start_time_local: `${r.isoDate}T07:41:12`, type_key: 'road_biking', distance_m: 60000 }));
      return { ok: true, json: async () => ({ data }) };
    }));

    await garminRideTracks(2026, rides);

    expect(Math.max(...groups.map((g) => g.length))).toBeLessThanOrEqual(8);
    expect(groups.flat().map(Number).sort((a, b) => a - b)).toEqual(rides.map((_, i) => i + 1));
  });
});
