/**
 * The season's rides as ribbons draped over the 3D relief: one strip per ride, in ride order, in
 * a single geometry. Revealing the season is then a draw range (no texture upload while the reader
 * scrolls), and a road ridden many times comes out darker because its translucent strips overlap.
 */
import * as THREE from 'three';
import type { YearReview } from '@/app/lib/year-review';

export interface RibbonSurface {
  /** Height of the relief under a sheet point (in %). */
  heightAt(x: number, y: number): number;
  /** Sheet % → world x/z. */
  toWorld(x: number, y: number): { x: number; z: number };
  /** Sheet edge in world units. */
  sheet: number;
}

/** Longest straight piece of ribbon, in sheet %: about the spacing of the relief grid (125 m). */
const MAX_STEP = 0.35;
/** Height of the ribbon above the ground, in world units. */
const LIFT = 0.012;

/** Course points densified so a ribbon never cuts through a hill between two points. */
function densify(path: number[]): number[] {
  const out: number[] = [path[0], path[1]];
  for (let i = 2; i < path.length; i += 2) {
    const ax = path[i - 2];
    const ay = path[i - 1];
    const bx = path[i];
    const by = path[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / MAX_STEP));
    for (let s = 1; s <= steps; s++) out.push(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
  }
  return out;
}

/** Inset from the sheet edge, in %: a course leaving the sheet stops at the cut face of the relief. */
const EDGE = 0.3;
const inside = (x: number, y: number): boolean => x >= EDGE && x <= 100 - EDGE && y >= EDGE && y <= 100 - EDGE;

/** The pieces of a course that lie on the sheet (a loop that leaves it and comes back gives two). */
export function onSheet(path: number[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i < path.length; i += 2) {
    if (inside(path[i], path[i + 1])) {
      run.push(path[i], path[i + 1]);
    } else {
      if (run.length >= 4) runs.push(run);
      run = [];
    }
  }
  if (run.length >= 4) runs.push(run);
  return runs;
}

function pushCourse(path: number[], width: number, surface: RibbonSurface, positions: number[], indices: number[]): void {
  for (const run of onSheet(path)) pushStrip(run, width, surface, positions, indices);
}

function pushStrip(path: number[], width: number, surface: RibbonSurface, positions: number[], indices: number[]): void {
  const n = path.length / 2;
  const first = positions.length / 3;
  for (let i = 0; i < n; i++) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(n - 1, i + 1);
    const a = surface.toWorld(path[prev * 2], path[prev * 2 + 1]);
    const b = surface.toWorld(path[next * 2], path[next * 2 + 1]);
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const p = surface.toWorld(path[i * 2], path[i * 2 + 1]);
    const y = surface.heightAt(path[i * 2], path[i * 2 + 1]) + LIFT;
    const hw = width / 2;
    positions.push(p.x - dz * hw, y, p.z + dx * hw, p.x + dz * hw, y, p.z - dx * hw);
  }
  for (let i = 0; i < n - 1; i++) {
    const v = first + i * 2;
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
}

function geometryOf(positions: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

export interface SeasonRibbons {
  /** Every ride, in order, at the given width. */
  geometry: THREE.BufferGeometry;
  /** First index of each ride in `geometry` (rides without a course, or off the sheet, take no indices). */
  starts: number[];
  /** End index of each ride. */
  ends: number[];
}

export function buildSeasonRibbons(review: YearReview, surface: RibbonSurface, width: number): SeasonRibbons {
  const positions: number[] = [];
  const indices: number[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const dense = new Map<string, number[]>();
  for (const ride of review.rides) {
    starts.push(indices.length);
    const route = ride.routeId ? review.routes[ride.routeId] : undefined;
    if (route) {
      if (!dense.has(route.id)) dense.set(route.id, densify(route.path));
      pushCourse(dense.get(route.id)!, width, surface, positions, indices);
    }
    ends.push(indices.length);
  }
  return { geometry: geometryOf(positions, indices), starts, ends };
}

/** Index count to draw for `revealed` rides (fractional: the last one is drawn in part). */
export function drawCount(ribbons: Pick<SeasonRibbons, 'starts' | 'ends'>, revealed: number): number {
  const { starts, ends } = ribbons;
  if (starts.length === 0 || revealed <= 0) return 0;
  const i = Math.floor(revealed);
  if (i >= starts.length) return ends[ends.length - 1];
  const segments = (ends[i] - starts[i]) / 6;
  return starts[i] + Math.floor(segments * (revealed - i)) * 6;
}

/** One course drawn whole, for the courses in focus. */
export function buildRouteRibbon(path: number[], surface: RibbonSurface, width: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  pushCourse(densify(path), width, surface, positions, indices);
  return geometryOf(positions, indices);
}
