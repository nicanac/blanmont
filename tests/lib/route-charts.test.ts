import { describe, it, expect } from 'vitest';
import {
  elevationSpark,
  gradeBand,
  gradeRuns,
  gradeSegments,
  niceTicks,
  ratingDistribution,
  recencyBand,
  smoothedGrades,
  sparkPaths,
} from '@/app/features/traces/lib/route-charts';
import { toCatalogueItem } from '@/app/lib/firebase/traces';
import {
  buildEntries,
  parseCatalogueParams,
  serializeCatalogueParams,
  DEFAULT_STATE,
  DEFAULT_SORT,
  SORT_OPTIONS,
} from '@/app/features/traces/lib/catalogue';
import type { Trace } from '@/app/types';

const DAY = 86_400_000;

describe('elevation sparkline', () => {
  it('resamples a profile into evenly spaced rounded elevations', () => {
    const spark = elevationSpark(
      [
        [0, 100],
        [5, 200],
        [10, 100],
      ],
      5
    );
    expect(spark).toEqual([100, 150, 200, 150, 100]);
  });

  it('gives nothing for a missing, short or malformed profile', () => {
    expect(elevationSpark(undefined)).toBeUndefined();
    expect(elevationSpark([[0, 100]])).toBeUndefined();
    expect(elevationSpark({ 0: [0, 1] } as unknown as [number, number][])).toBeUndefined();
    expect(elevationSpark([[0, 100], [0, 120]])).toBeUndefined();
  });

  it('ships 32 points with the slim catalogue item, not the full profile', () => {
    const profile: [number, number][] = Array.from({ length: 400 }, (_, i) => [i * 0.1, 100 + (i % 50)]);
    const item = toCatalogueItem({
      id: 't1',
      name: 'Boucle',
      distance: 40,
      surface: 'Road',
      quality: 3,
      description: '',
      elevationProfile: profile,
    } as Trace);
    expect(item).not.toHaveProperty('elevationProfile');
    expect(item.elevationSpark).toHaveLength(32);
    // Entries read the slim spark, or compute it from a full trace.
    expect(buildEntries([item])[0].spark).toHaveLength(32);
    expect(buildEntries([{ id: 't2', name: 'x', distance: 1, surface: '', quality: 0, description: '', elevationProfile: profile }])[0].spark).toHaveLength(32);
    expect(buildEntries([{ id: 't3', name: 'x', distance: 1, surface: '', quality: 0, description: '' }])[0].spark).toBeNull();
  });

  it('draws a flat route as a visible line in its box', () => {
    const paths = sparkPaths([50, 50, 50], 120, 28, 2);
    expect(paths?.line).toMatch(/^M0\.0,/);
    expect(paths?.area.endsWith('L120,28 L0,28 Z')).toBe(true);
    expect(sparkPaths([1], 10, 10)).toBeNull();
  });
});

describe('recency bands', () => {
  const now = Date.UTC(2026, 11, 4);
  it('splits last-ridden dates into 3 months, 12 months, older, unknown', () => {
    expect(recencyBand(now - 10 * DAY, now)).toBe('recent');
    expect(recencyBand(now - 200 * DAY, now)).toBe('annee');
    expect(recencyBand(now - 400 * DAY, now)).toBe('ancien');
    expect(recencyBand(null, now)).toBe('inconnu');
  });
});

describe('scatter ticks', () => {
  it('rounds the axis to readable steps', () => {
    expect(niceTicks(137)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(1840)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });

  it('keeps the scatter view in the URL', () => {
    const params = serializeCatalogueParams({ ...DEFAULT_STATE, view: 'nuage' });
    expect(params.get('vue')).toBe('nuage');
    expect(parseCatalogueParams(params).view).toBe('nuage');
  });

  it('sorts by newest added by default, and keeps that first in the sort menu', () => {
    expect(DEFAULT_SORT).toBe('recents');
    expect(SORT_OPTIONS[0].id).toBe('recents');
    expect(parseCatalogueParams(new URLSearchParams('')).sort).toBe('recents');
    // The default stays out of the URL; any other choice is kept.
    expect(serializeCatalogueParams(DEFAULT_STATE).has('tri')).toBe(false);
    const rated = serializeCatalogueParams({ ...DEFAULT_STATE, sort: 'note' });
    expect(rated.get('tri')).toBe('note');
    expect(parseCatalogueParams(rated).sort).toBe('note');
  });
});

describe('grade', () => {
  it('maps a percentage to its band', () => {
    expect(gradeBand(-5)).toBe('descente');
    expect(gradeBand(1)).toBe('plat');
    expect(gradeBand(4)).toBe('modere');
    expect(gradeBand(7)).toBe('raide');
    expect(gradeBand(12)).toBe('mur');
    expect(gradeBand(Number.NaN)).toBe('plat');
  });

  it('smooths grades over a window instead of trusting one noisy step', () => {
    // 1 km flat, then 1 km at 8 %, sampled every 100 m, with one 3 m GPS spike at 0.5 km.
    const profile: [number, number][] = [];
    for (let i = 0; i <= 20; i++) {
      const km = i / 10;
      const ele = km <= 1 ? 100 : 100 + (km - 1) * 80;
      profile.push([km, i === 5 ? ele + 3 : ele]);
    }
    const g = smoothedGrades(profile);
    expect(gradeBand(g[5])).toBe('plat');
    expect(gradeBand(g[16])).toBe('raide');
  });

  it('groups consecutive bands into runs that share their boundary point', () => {
    expect(gradeRuns(['plat', 'plat', 'raide', 'raide', 'plat'])).toEqual([
      { band: 'plat', from: 0, to: 1 },
      { band: 'raide', from: 1, to: 3 },
      { band: 'plat', from: 3, to: 4 },
    ]);
  });

  it('colours the map line by placing each position on the profile by distance', () => {
    // A straight line north, 2 km; the profile climbs on its second half.
    const positions: [number, number][] = Array.from({ length: 21 }, (_, i) => [50 + (i * 0.1) / 111.2, 4.6]);
    const profile: [number, number][] = Array.from({ length: 21 }, (_, i) => {
      const km = i / 10;
      return [km, km <= 1 ? 100 : 100 + (km - 1) * 100];
    });
    const segs = gradeSegments(positions, profile);
    expect(segs.map((s) => s.band)).toEqual(['plat', 'modere', 'mur']);
    // Pieces join: the last point of one is the first of the next.
    expect(segs[0].positions.at(-1)).toEqual(segs[1].positions[0]);
    expect(segs.reduce((n, s) => n + s.positions.length, 0)).toBe(positions.length + segs.length - 1);
    expect(gradeSegments(positions, undefined)).toEqual([]);
  });
});

describe('rating distribution', () => {
  it('counts reviews per star, 5 first, ignoring out-of-range values', () => {
    expect(ratingDistribution([5, 5, '4', 3.6, 0, 9, null])).toEqual([
      { stars: 5, count: 2 },
      { stars: 4, count: 2 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ]);
  });
});
