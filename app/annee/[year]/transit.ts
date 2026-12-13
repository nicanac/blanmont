/**
 * The season as a transit network, for the 3D sheet of /annee/[year] (art direction: the
 * Lemo Opuscar transit-map style guide, CC BY-NC 4.0, used as reference only).
 *
 * Every course ridden is a line out of Blanmont, on its real roads, in its own colour; courses
 * sharing a road run side by side in lanes instead of covering each other. Villages and towns a
 * line passes are its stops, a stop on two lines or more is an interchange, Blanmont is the hub.
 * A line exists only as far as its tip has travelled: it draws while its first ride is told. The
 * map runs out to the whole of Belgium, so a course is never cut at an edge.
 * Pure maths, no three.js, so it is tested on its own.
 */
import { territory, type TerritoryPlace } from '@/app/components/carte/territory';
import type { YearReview } from '@/app/lib/year-review';
import { HUB } from '@/app/lib/year-review-story';
import { buildLap, type Lap } from './peloton';

/** Line inks, spaced round the colour wheel; the first course of the year takes the club red. */
export const LINE_COLOURS = [
  '#e3002b',
  '#0a6cb5',
  '#00964b',
  '#f2a900',
  '#8a3f98',
  '#00a3d9',
  '#ef5b25',
  '#7d5a3c',
  '#e2007a',
  '#008f86',
  '#4b5bd6',
  '#93b800',
];

/** Lane spacing between lines that share a road, sheet %. */
export const LANE = 0.52;
/** Lane of each line, in lane widths: the first course in the middle, the next ones either side. */
const LANES = [0, 1, -1, 2, -2];
/** Longest step between two points of a line, sheet %. */
const MAX_STEP = 0.6;
/** A place this close to a course (sheet %) is one of its stops. */
const STOP_REACH = 0.9;
/** Stops closer than this to each other or to the hub are merged into the first one kept. */
const STOP_SPACING = 3.2;
const MAX_STOPS = 44;
/** A city off the 32 km sheet is a stop when a course passes this close to its centre, sheet %. */
const CITY_REACH = 2.4;
/** Most cities off the 32 km sheet taken as stops. */
const MAX_CITY_STOPS = 10;

export interface TransitLine {
  id: string;
  name: string;
  colour: string;
  /** Order of first ride in the season, 0-based. */
  order: number;
  /** Index in `review.rides` of the first ride on the course: the line draws while it is told. */
  firstRide: number;
  /** Every ride on the course, in ride order. */
  rides: number[];
  /** The course, densified and moved onto its lane: x, y pairs in sheet %. */
  path: Float32Array;
  /** Distance from the start to each point, sheet %. */
  cumulative: Float32Array;
  length: number;
  /** The same course as a closed loop, for the riders. */
  lap: Lap;
}

export type StopKind = 'hub' | 'interchange' | 'stop';

export interface TransitStop {
  name: string;
  kind: StopKind;
  /** A city of the country map rather than a village of the 32 km sheet. */
  city: boolean;
  x: number;
  y: number;
  /** Lines calling here, with how far along each one (0–1) the stop lies. */
  calls: Array<{ line: string; at: number }>;
}

export interface TransitNetwork {
  lines: TransitLine[];
  stops: TransitStop[];
}

function densify(path: ArrayLike<number>): number[] {
  const out: number[] = [path[0], path[1]];
  for (let i = 2; i + 1 < path.length; i += 2) {
    const ax = path[i - 2];
    const ay = path[i - 1];
    const bx = path[i];
    const by = path[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / MAX_STEP));
    for (let s = 1; s <= steps; s++) out.push(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
  }
  return out;
}

/** The path moved sideways by `offset` (sheet %, positive to the left of travel). */
export function offsetPath(path: ArrayLike<number>, offset: number): number[] {
  const n = path.length / 2;
  if (offset === 0 || n < 2) return Array.from(path);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let dx = path[b * 2] - path[a * 2];
    let dy = path[b * 2 + 1] - path[a * 2 + 1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    // Left of travel on a map whose y grows southward.
    out.push(path[i * 2] + dy * offset, path[i * 2 + 1] - dx * offset);
  }
  return out;
}

/** Whether a point lies on the 32 km sheet. */
export const onSheet = (x: number, y: number): boolean => x >= 0 && x <= 100 && y >= 0 && y <= 100;

/** A city of the country map (public/carte/belgium.json), in sheet %. */
export interface CountryCity {
  name: string;
  x: number;
  y: number;
  population: number;
}

function cumulativeOf(path: number[]): Float32Array {
  const n = path.length / 2;
  const out = new Float32Array(n);
  for (let i = 1; i < n; i++) out[i] = out[i - 1] + Math.hypot(path[i * 2] - path[i * 2 - 2], path[i * 2 + 1] - path[i * 2 - 1]);
  return out;
}

/** Nearest point of a path to (x, y): its distance and how far along the path it is (0–1). */
export function nearestOnPath(path: ArrayLike<number>, cumulative: ArrayLike<number>, x: number, y: number): { distance: number; at: number } {
  let best = Infinity;
  let at = 0;
  const n = path.length / 2;
  const length = cumulative[n - 1] || 1;
  for (let i = 0; i + 1 < n; i++) {
    const ax = path[i * 2];
    const ay = path[i * 2 + 1];
    const ex = path[i * 2 + 2] - ax;
    const ey = path[i * 2 + 3] - ay;
    const seg = ex * ex + ey * ey || 1;
    const f = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / seg));
    const d = Math.hypot(ax + ex * f - x, ay + ey * f - y);
    if (d < best) {
      best = d;
      at = (cumulative[i] + Math.sqrt(seg) * f) / length;
    }
  }
  return { distance: best, at };
}

/**
 * The network of a season: one line per course ridden, in order of first ride, and its stops: the
 * villages and towns of the 32 km sheet, and the cities off it that a course passes.
 */
export function buildNetwork(
  review: YearReview,
  places: TerritoryPlace[] = territory.places,
  cities: CountryCity[] = []
): TransitNetwork {
  const lines: TransitLine[] = [];
  const byId = new Map<string, TransitLine>();
  review.rides.forEach((ride, i) => {
    const route = ride.routeId ? review.routes[ride.routeId] : undefined;
    if (!route || route.path.length < 4) return;
    const known = byId.get(route.id);
    if (known) {
      known.rides.push(i);
      return;
    }
    const order = lines.length;
    const dense = densify(route.path);
    const path = offsetPath(dense, LANES[order % LANES.length] * LANE);
    const cumulative = cumulativeOf(path);
    const line: TransitLine = {
      id: route.id,
      name: route.name,
      colour: LINE_COLOURS[order % LINE_COLOURS.length],
      order,
      firstRide: i,
      rides: [i],
      path: Float32Array.from(path),
      cumulative,
      length: cumulative[cumulative.length - 1],
      lap: buildLap(path),
    };
    lines.push(line);
    byId.set(route.id, line);
  });

  // Stops: the hub first, then towns before villages, the bigger first, spaced out.
  const hub: TransitStop = { name: 'Blanmont', kind: 'hub', city: false, x: HUB.x, y: HUB.y, calls: lines.map((l) => ({ line: l.id, at: 0 })) };
  const stops: TransitStop[] = [hub];
  const raw = lines.map((l) => {
    const dense = densify(review.routes[l.id].path);
    return { line: l, path: dense, cumulative: cumulativeOf(dense) };
  });
  const candidates = places
    .filter((p) => (p.kind === 'town' || p.kind === 'village') && onSheet(p.x, p.y) && p.name !== 'Blanmont')
    .sort((a, b) => (a.kind === b.kind ? (b.population ?? 0) - (a.population ?? 0) : a.kind === 'town' ? -1 : 1));
  for (const place of candidates) {
    if (stops.length > MAX_STOPS) break;
    if (stops.some((s) => Math.hypot(s.x - place.x, s.y - place.y) < STOP_SPACING)) continue;
    const calls = raw
      .map(({ line, path, cumulative }) => ({ line: line.id, ...nearestOnPath(path, cumulative, place.x, place.y) }))
      .filter((c) => c.distance < STOP_REACH)
      .map(({ line, at }) => ({ line, at }));
    if (calls.length === 0) continue;
    stops.push({ name: place.name, kind: calls.length > 1 ? 'interchange' : 'stop', city: false, x: place.x, y: place.y, calls });
  }
  // Cities off the sheet, the bigger first: they carry the names when the camera is far out.
  let cityStops = 0;
  for (const city of [...cities].sort((a, b) => b.population - a.population)) {
    if (cityStops >= MAX_CITY_STOPS) break;
    if (onSheet(city.x, city.y)) continue;
    if (stops.some((s) => Math.hypot(s.x - city.x, s.y - city.y) < STOP_SPACING * 2)) continue;
    const calls = raw
      .map(({ line, path, cumulative }) => ({ line: line.id, ...nearestOnPath(path, cumulative, city.x, city.y) }))
      .filter((c) => c.distance < CITY_REACH)
      .map(({ line, at }) => ({ line, at }));
    if (calls.length === 0) continue;
    stops.push({ name: city.name, kind: calls.length > 1 ? 'interchange' : 'stop', city: true, x: city.x, y: city.y, calls });
    cityStops++;
  }
  return { lines, stops };
}

/** How much of a line is drawn when `revealed` rides have been told (0–1). */
export function drawnShare(line: TransitLine, revealed: number): number {
  return Math.min(1, Math.max(0, revealed - line.firstRide));
}

/** Number of path points a line has drawn, for a draw range on its strip. */
export function drawnPoints(line: TransitLine, share: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return line.cumulative.length;
  const target = share * line.length;
  let lo = 0;
  let hi = line.cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (line.cumulative[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Whether a stop has been reached: the first of its lines has drawn past it. */
export function stopReached(stop: TransitStop, lines: Map<string, TransitLine>, revealed: number): boolean {
  if (stop.kind === 'hub') return true;
  return stop.calls.some((c) => {
    const line = lines.get(c.line);
    return line ? drawnShare(line, revealed) >= c.at : false;
  });
}

export interface LabelBox {
  /** Label size, sheet %. */
  width: number;
  height: number;
}

/** Eight positions round a stop, in order of preference: right, left, above, below, then the diagonals. */
const SPOTS: Array<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];

/**
 * Label of each stop placed once against the finished network (so it never jumps as lines grow):
 * the first of eight positions that overlaps no label placed before and no other stop. Returns
 * the centre of each label in sheet %, or null when no position is free (the label is dropped).
 * Stops keep their order within a rank, so the first given (the biggest city) wins a contested spot.
 */
export function placeLabels(
  stops: Array<Pick<TransitStop, 'kind' | 'x' | 'y'>>,
  boxes: LabelBox[],
  gap: number,
  /** Size of the stop discs relative to close in (labels placed for a far-out camera pass more). */
  scale = 1
): Array<{ x: number; y: number } | null> {
  const taken: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const discs = stops.map((s) => ({ x: s.x, y: s.y, r: (s.kind === 'hub' ? 1.6 : 0.8) * scale }));
  const order = stops.map((_, i) => i).sort((a, b) => rank(stops[a].kind) - rank(stops[b].kind));
  const out: Array<{ x: number; y: number } | null> = stops.map(() => null);
  for (const i of order) {
    const stop = stops[i];
    const box = boxes[i];
    const r = discs[i].r + gap;
    for (const [sx, sy] of SPOTS) {
      const cx = stop.x + sx * (r + box.width / 2);
      const cy = stop.y + sy * (r + box.height / 2);
      const rect = { x0: cx - box.width / 2, y0: cy - box.height / 2, x1: cx + box.width / 2, y1: cy + box.height / 2 };
      const hitsLabel = taken.some((t) => rect.x0 < t.x1 && rect.x1 > t.x0 && rect.y0 < t.y1 && rect.y1 > t.y0);
      const hitsStop = discs.some((d, k) => {
        if (k === i) return false;
        const nx = Math.min(Math.max(d.x, rect.x0), rect.x1);
        const ny = Math.min(Math.max(d.y, rect.y0), rect.y1);
        return Math.hypot(nx - d.x, ny - d.y) < d.r;
      });
      if (hitsLabel || hitsStop) continue;
      taken.push(rect);
      out[i] = { x: cx, y: cy };
      break;
    }
  }
  return out;
}

function rank(kind: StopKind): number {
  return kind === 'hub' ? 0 : kind === 'interchange' ? 1 : 2;
}
