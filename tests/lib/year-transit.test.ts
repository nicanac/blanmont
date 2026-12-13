import { describe, expect, it } from 'vitest';
import type { YearReview } from '@/app/lib/year-review';
import { HUB } from '@/app/lib/year-review-story';
import {
  LANE,
  LINE_COLOURS,
  buildNetwork,
  drawnPoints,
  drawnShare,
  nearestOnPath,
  offsetPath,
  placeLabels,
  stopReached,
} from '@/app/annee/[year]/transit';

/** Two courses out of the hub: one east past "Est", one north past "Nord", and a ride with no trace. */
function review(): YearReview {
  const east = [HUB.x, HUB.y, 60, HUB.y, 70, HUB.y, 70, 60, HUB.x, 60, HUB.x, HUB.y];
  const north = [HUB.x, HUB.y, HUB.x, 40, HUB.x, 30, 60, 30, 60, HUB.y, HUB.x, HUB.y];
  const ride = (routeId: string | undefined, month: number) => ({ routeId, month, riders: 8 });
  return {
    rides: [ride('east', 1), ride(undefined, 1), ride('north', 2), ride('east', 3)],
    routes: {
      east: { id: 'east', name: 'Est', path: east },
      north: { id: 'north', name: 'Nord', path: north },
    },
  } as unknown as YearReview;
}

const places = [
  { name: 'Est', kind: 'village', x: 70, y: HUB.y + 0.3 },
  { name: 'Nord', kind: 'town', x: HUB.x, y: 30 },
  { name: 'Croisement', kind: 'village', x: 60, y: 30.2 },
  { name: 'Loin', kind: 'village', x: 20, y: 20 },
  { name: 'Hameau', kind: 'hamlet', x: 70, y: 55 },
  { name: 'Blanmont', kind: 'village', x: HUB.x, y: HUB.y },
];

describe('transit network', () => {
  const net = buildNetwork(review(), places);

  it('makes one line per course, in order of first ride, with its own ink', () => {
    expect(net.lines.map((l) => l.id)).toEqual(['east', 'north']);
    expect(net.lines[0].firstRide).toBe(0);
    expect(net.lines[1].firstRide).toBe(2);
    expect(net.lines[0].rides).toEqual([0, 3]);
    expect(net.lines[0].colour).toBe(LINE_COLOURS[0]);
    expect(net.lines[1].colour).not.toBe(net.lines[0].colour);
  });

  it('puts the second line on its own lane beside the first', () => {
    // The east course runs along y = HUB.y going east: its lane is the middle one.
    expect(net.lines[0].path[1]).toBeCloseTo(HUB.y, 5);
    // A path moved one lane to the left of eastward travel sits north (smaller y).
    const moved = offsetPath([0, 50, 10, 50], LANE);
    expect(moved[1]).toBeCloseTo(50 - LANE, 5);
    expect(moved[3]).toBeCloseTo(50 - LANE, 5);
  });

  it('densifies the courses so a draw range grows smoothly', () => {
    const line = net.lines[0];
    for (let i = 2; i < line.path.length; i += 2) {
      expect(Math.hypot(line.path[i] - line.path[i - 2], line.path[i + 1] - line.path[i - 1])).toBeLessThanOrEqual(0.61);
    }
    expect(line.length).toBeCloseTo(line.cumulative[line.cumulative.length - 1], 5);
  });

  it('calls at the villages and towns a course passes, the hub first, hamlets and far places left out', () => {
    expect(net.stops[0]).toMatchObject({ name: 'Blanmont', kind: 'hub' });
    const names = net.stops.map((s) => s.name);
    expect(names).toContain('Est');
    expect(names).toContain('Nord');
    expect(names).not.toContain('Loin');
    expect(names).not.toContain('Hameau');
    expect(names.filter((n) => n === 'Blanmont')).toHaveLength(1);
  });

  it('makes a stop on two lines an interchange, and knows how far along each line it lies', () => {
    const crossing = net.stops.find((s) => s.name === 'Croisement');
    // Croisement is on the north course only (the east course never goes there).
    expect(crossing?.kind).toBe('stop');
    const est = net.stops.find((s) => s.name === 'Est')!;
    expect(est.calls).toHaveLength(1);
    expect(est.calls[0].at).toBeGreaterThan(0.2);
    expect(est.calls[0].at).toBeLessThan(0.45);
    const both = buildNetwork(review(), [{ name: 'Coin', kind: 'village', x: 60, y: HUB.y }]);
    expect(both.stops.find((s) => s.name === 'Coin')?.kind).toBe('interchange');
  });

  it('draws a line only while its first ride is told, and keeps it after', () => {
    const [east, north] = net.lines;
    expect(drawnShare(east, 0)).toBe(0);
    expect(drawnShare(east, 0.5)).toBe(0.5);
    expect(drawnShare(east, 3)).toBe(1);
    expect(drawnShare(north, 1.5)).toBe(0);
    expect(drawnPoints(east, 0)).toBe(0);
    expect(drawnPoints(east, 1)).toBe(east.cumulative.length);
    const half = drawnPoints(east, 0.5);
    expect(east.cumulative[half - 1]).toBeLessThanOrEqual(east.length / 2 + 1e-6);
    expect(east.cumulative[half]).toBeGreaterThan(east.length / 2);
  });

  it('reaches a stop once the first of its lines has drawn past it', () => {
    const lines = new Map(net.lines.map((l) => [l.id, l]));
    const est = net.stops.find((s) => s.name === 'Est')!;
    expect(stopReached(est, lines, 0.1)).toBe(false);
    expect(stopReached(est, lines, 0.6)).toBe(true);
    expect(stopReached(net.stops[0], lines, 0)).toBe(true);
  });

  it('never cuts a course at the edge of the 32 km sheet', () => {
    const far = { ...review(), routes: { ...review().routes } } as YearReview;
    far.routes.east = { ...far.routes.east, path: [HUB.x, HUB.y, 180, HUB.y, 180, 70, HUB.x, HUB.y] } as never;
    const line = buildNetwork(far, places).lines[0];
    expect(Math.max(...Array.from(line.path).filter((_, i) => i % 2 === 0))).toBeGreaterThan(179);
  });

  it('calls at a city off the sheet that a course passes, the biggest first', () => {
    const far = { ...review(), routes: { ...review().routes } } as YearReview;
    far.routes.east = { ...far.routes.east, path: [HUB.x, HUB.y, 180, HUB.y, 180, 70, HUB.x, HUB.y] } as never;
    const cities = [
      { name: 'Ville', x: 150, y: HUB.y + 1, population: 50000 },
      { name: 'Loin', x: 150, y: 20, population: 90000 },
      { name: 'Dedans', x: 60, y: HUB.y, population: 30000 },
    ];
    const net = buildNetwork(far, places, cities);
    const ville = net.stops.find((s) => s.name === 'Ville');
    expect(ville).toMatchObject({ city: true, kind: 'stop' });
    expect(net.stops.some((s) => s.name === 'Loin')).toBe(false);
    // Cities on the 32 km sheet are left to its villages.
    expect(net.stops.some((s) => s.name === 'Dedans')).toBe(false);
  });

  it('measures the nearest point of a path', () => {
    const near = nearestOnPath([0, 0, 10, 0], [0, 10], 5, 2);
    expect(near.distance).toBeCloseTo(2, 5);
    expect(near.at).toBeCloseTo(0.5, 5);
  });
});

describe('stop labels', () => {
  it('puts a label right of its stop when free, and on another side when that would cover a stop', () => {
    const stops = [
      { name: 'A', kind: 'stop' as const, city: false, x: 50, y: 50, calls: [] },
      { name: 'B', kind: 'stop' as const, city: false, x: 53, y: 50, calls: [] },
    ];
    const spots = placeLabels(stops, [{ width: 4, height: 1 }, { width: 4, height: 1 }], 0.3);
    // Right of A would cover stop B: A's name goes left; B's right side is free.
    expect(spots[0]!.x).toBeLessThan(50);
    expect(spots[0]!.y).toBeCloseTo(50, 5);
    expect(spots[1]!.x).toBeGreaterThan(53);
    const alone = placeLabels([stops[0]], [{ width: 4, height: 1 }], 0.3);
    expect(alone[0]!.x).toBeGreaterThan(50);
  });

  it('drops a label with no free side', () => {
    // A stop boxed in by eight neighbours one unit away: every side of it touches one of their discs.
    const ring = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ kind: 'stop' as const, x: 50 + dx, y: 50 + dy })));
    const centre = ring.findIndex((s) => s.x === 50 && s.y === 50);
    const spots = placeLabels(ring, ring.map(() => ({ width: 3, height: 1 })), 0.3);
    expect(spots[centre]).toBeNull();
  });

});
