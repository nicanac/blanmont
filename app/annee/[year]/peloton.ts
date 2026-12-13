/**
 * The living figures of /annee/[year]: where each little rider of a peloton is and how its legs
 * turn. Pure maths, no three.js, so it is tested on its own.
 *
 * Laps are closed polylines in sheet % (x east, y south, like the map). A peloton rolls out from the
 * start of its lap two abreast and loops it for as long as its chapter is on screen.
 */
import { CLOCK_RADIUS, clockPoint } from '@/app/lib/year-review-story';

export interface Lap {
  /** x, y pairs in sheet %. */
  points: Float32Array;
  /** Distance from the start to each point, in sheet %; the last entry closes the loop. */
  cumulative: Float32Array;
  length: number;
}

export interface LapSample {
  x: number;
  y: number;
  /** Unit direction of travel, in sheet axes. */
  dx: number;
  dy: number;
}

/** A lap through the given points, closed back to the first one. Points closer than 0.05 % are merged. */
export function buildLap(xy: ArrayLike<number>): Lap {
  const kept: number[] = [];
  for (let i = 0; i + 1 < xy.length; i += 2) {
    const x = Math.min(100, Math.max(0, xy[i]));
    const y = Math.min(100, Math.max(0, xy[i + 1]));
    const n = kept.length;
    if (n >= 2 && Math.hypot(x - kept[n - 2], y - kept[n - 1]) < 0.05) continue;
    kept.push(x, y);
  }
  if (kept.length < 4) kept.push(kept[0] + 0.1, kept[1]);
  const count = kept.length / 2;
  const cumulative = new Float32Array(count + 1);
  for (let i = 1; i <= count; i++) {
    const a = (i - 1) * 2;
    const b = (i % count) * 2;
    cumulative[i] = cumulative[i - 1] + Math.hypot(kept[b] - kept[a], kept[b + 1] - kept[a + 1]);
  }
  return { points: Float32Array.from(kept), cumulative, length: cumulative[count] };
}

/** Position and heading at distance `s` along the lap (wraps both ways). */
export function sampleLap(lap: Lap, s: number, out: LapSample): LapSample {
  const { points, cumulative, length } = lap;
  const count = points.length / 2;
  const d = ((s % length) + length) % length;
  // Binary search for the segment holding d.
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = lo * 2;
  const b = ((lo + 1) % count) * 2;
  const seg = cumulative[lo + 1] - cumulative[lo] || 1;
  const f = (d - cumulative[lo]) / seg;
  const ex = points[b] - points[a];
  const ey = points[b + 1] - points[a + 1];
  const norm = Math.hypot(ex, ey) || 1;
  out.x = points[a] + ex * f;
  out.y = points[a + 1] + ey * f;
  out.dx = ex / norm;
  out.dy = ey / norm;
  return out;
}

/** Club start: the Place de la Féchère, in the middle of the sheet. */
const PLACE = { x: 50, y: 50 };
/** Half the width of a course-less ride's loop, either side of the ring, in sheet %. */
const TURN = 2.2;
/** Half the angle a course-less ride's loop runs along the clock (radians, about ±12°). */
const SWEEP = 0.22;

/**
 * Loop for a ride with no course: an oval round its column along the clock, forward (the way the
 * year turns) just outside the ring and back just inside it. The month camera looks along the
 * ring, so the riders are side-on for most of the lap and their legs read.
 */
export function clockLap(angle: number, radius = CLOCK_RADIUS, steps = 40): Lap {
  const xy: number[] = [];
  const arc = (r: number, from: number, to: number): void => {
    for (let k = 0; k < steps; k++) {
      const p = clockPoint(from + ((to - from) * k) / steps, r);
      xy.push(p.x, p.y);
    }
  };
  const turn = (centre: number, outward: boolean): void => {
    // Half circle joining the two lanes at one end, its centre on the ring.
    const c = clockPoint(centre, radius);
    const ux = (c.x - PLACE.x) / radius;
    const uy = (c.y - PLACE.y) / radius;
    // Tangent of the clock, the way the year turns.
    const tx = -uy;
    const ty = ux;
    const sign = outward ? -1 : 1;
    for (let k = 0; k < steps / 2; k++) {
      const a = (Math.PI * k) / (steps / 2);
      const radial = Math.cos(a) * sign;
      const along = Math.sin(a) * (outward ? -1 : 1);
      xy.push(c.x + TURN * (ux * radial + tx * along), c.y + TURN * (uy * radial + ty * along));
    }
  };
  arc(radius + TURN, angle - SWEEP, angle + SWEEP);
  turn(angle + SWEEP, false);
  arc(radius - TURN, angle + SWEEP, angle - SWEEP);
  turn(angle - SWEEP, true);
  return buildLap(xy);
}

/** The club circling the Place, for the opening shot. */
export function placeLap(radius = 5, steps = 48): Lap {
  const xy: number[] = [];
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * 2 * Math.PI;
    xy.push(PLACE.x + radius * Math.cos(a), PLACE.y - radius * Math.sin(a));
  }
  return buildLap(xy);
}

/** Little riders drawn for a peloton: one per rider, at least three, at most MAX_CAST. */
export const MAX_CAST = 30;
export function castSize(riders: number): number {
  return Math.max(3, Math.min(MAX_CAST, Math.round(riders)));
}

/** Formation of rider `j`: row behind the front and side offset, two abreast, the odd last one in the middle. */
export function formation(j: number, size: number): { row: number; lane: number } {
  const row = Math.floor(j / 2);
  const alone = size % 2 === 1 && j === size - 1;
  return { row, lane: alone ? 0 : j % 2 === 0 ? -1 : 1 };
}

/** Stable 0–1 hash of two integers, for jerseys and the small speed differences inside a peloton. */
export function hash01(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Side view of the rider, in figure units (1 = rider height): x forward, y up. */
export const BODY = {
  wheel: 0.18,
  hubX: 0.32,
  bottomBracket: { x: 0, y: 0.17 },
  crank: 0.075,
  hip: { x: -0.1, y: 0.66 },
  thigh: 0.3,
  shin: 0.3,
} as const;

export interface Leg {
  hip: { x: number; y: number };
  knee: { x: number; y: number };
  foot: { x: number; y: number };
}

/**
 * One leg on its pedal, two-bone IK: the foot rides the crank circle (`phase` 0 = top, turning
 * forward), the knee bends in front of the hip-to-foot line. `hip` may move (bob, out of the saddle).
 */
export function pedalLeg(phase: number, hip: { x: number; y: number } = BODY.hip): Leg {
  const { bottomBracket: bb, crank, thigh, shin } = BODY;
  const foot = { x: bb.x + crank * Math.sin(phase), y: bb.y + crank * Math.cos(phase) };
  const fx = foot.x - hip.x;
  const fy = foot.y - hip.y;
  const reach = Math.min(thigh + shin - 1e-4, Math.max(Math.abs(thigh - shin) + 1e-4, Math.hypot(fx, fy)));
  const base = Math.atan2(fy, fx);
  const bend = Math.acos((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach));
  // Pointing down, a counter-clockwise turn swings the knee forward.
  const knee = { x: hip.x + thigh * Math.cos(base + bend), y: hip.y + thigh * Math.sin(base + bend) };
  return { hip, knee, foot };
}
