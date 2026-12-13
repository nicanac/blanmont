/**
 * Set dressing of the 3D sheet: where the pixel trees and village houses stand. Trees follow the
 * woods of the map, houses the OSM places (a church and a few houses per village, more per town).
 * The clock ring and the Place stay clear so the columns read. Pure and deterministic: the same
 * sheet always gets the same trees.
 */
import { CLOCK_RADIUS } from '@/app/lib/year-review-story';

export type PropKind = 'tree' | 'tree-b' | 'conifer' | 'house' | 'church';

export interface Prop {
  kind: PropKind;
  /** Sheet % (x east, y south). */
  x: number;
  y: number;
  /** Size multiplier (1 = the tile's nominal size). */
  scale: number;
}

export interface Place {
  name: string;
  kind: string;
  x: number;
  y: number;
}

/** Deterministic 0–1 noise from integers (a small integer hash). */
export function hash01(a: number, b = 0, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function nameSeed(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h | 0;
}

/** Half width of the cleared track along the clock ring, and the clear disc round the Place, in sheet %. */
const RING_CLEAR = 3;
const PLACE_CLEAR = 3.5;
const EDGE = 1.2;

export function keepsClear(x: number, y: number): boolean {
  const r = Math.hypot(x - 50, y - 50);
  if (r < PLACE_CLEAR) return false;
  if (Math.abs(r - CLOCK_RADIUS) < RING_CLEAR) return false;
  return x > EDGE && x < 100 - EDGE && y > EDGE && y < 100 - EDGE;
}

export interface TreeOptions {
  /** Grid spacing in sheet %. */
  step?: number;
  /** Minimum woods cover (0–1) of a cell to plant it. */
  threshold?: number;
  max?: number;
}

/** Trees on a jittered grid wherever `cover(x, y)` (woods share around a sheet point, 0–1) is high enough. */
export function placeTrees(cover: (x: number, y: number) => number, options: TreeOptions = {}): Prop[] {
  const step = options.step ?? 1.5;
  const threshold = options.threshold ?? 0.4;
  const max = options.max ?? 1600;
  const out: Prop[] = [];
  const n = Math.floor(100 / step);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 + (hash01(i, j, 1) - 0.5) * 0.9) * step;
      const y = (j + 0.5 + (hash01(i, j, 2) - 0.5) * 0.9) * step;
      if (!keepsClear(x, y) || cover(x, y) < threshold) continue;
      const pick = hash01(i, j, 3);
      out.push({ kind: pick < 0.28 ? 'conifer' : pick < 0.64 ? 'tree' : 'tree-b', x, y, scale: 0.85 + hash01(i, j, 4) * 0.35 });
    }
  }
  if (out.length <= max) return out;
  // Thin evenly rather than cutting the south of the sheet off.
  const keep = max / out.length;
  return out.filter((_, k) => hash01(k, 7, 5) < keep);
}

/** A church and houses round each place: towns get four houses, villages one; hamlets and stations stay map names. */
export function placeVillages(places: Place[]): Prop[] {
  const out: Prop[] = [];
  for (const place of places) {
    const houses = place.kind === 'town' ? 4 : place.kind === 'village' ? 1 : 0;
    if (houses === 0) continue;
    const seed = nameSeed(place.name);
    if (keepsClear(place.x, place.y)) out.push({ kind: 'church', x: place.x, y: place.y, scale: place.kind === 'town' ? 1.15 : 1 });
    const radius = place.kind === 'town' ? 1.1 : 0.7;
    for (let k = 0; k < houses; k++) {
      const a = (k / houses) * Math.PI * 2 + hash01(seed, k, 1) * 1.2;
      const r = radius * (0.7 + hash01(seed, k, 2) * 0.6);
      const x = place.x + Math.cos(a) * r;
      const y = place.y + Math.sin(a) * r;
      if (keepsClear(x, y)) out.push({ kind: 'house', x, y, scale: 0.85 + hash01(seed, k, 3) * 0.3 });
    }
  }
  return out;
}
