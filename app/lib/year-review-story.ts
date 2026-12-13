import { projectToSheet } from '@/app/components/carte/territory';
import type { YearReview } from './year-review';

/**
 * The chapters of the year-in-review page and what the 3D sheet shows for each one.
 * Pure: the view measures which chapter is on screen and how far it has scrolled (`t`, 0–1),
 * and `sceneShot` turns that into the camera, the rides inked so far and the courses in focus.
 *
 * The 3D sheet draws the season as a transit map: each course ridden is a line out of Blanmont,
 * inked while its first ride is told, and little riders run on the finished lines. The season
 * clock below (one mark per ride at its day of the year) is what the flat poster prints.
 */

export type RecordKey = 'biggestPeloton' | 'longest' | 'toughest';

export type StoryStep =
  | { kind: 'intro' }
  | { kind: 'month'; month: number; from: number; to: number; order: number; of: number }
  | { kind: 'record'; record: RecordKey; ride: number; order: number }
  | { kind: 'carre-vert' }
  | { kind: 'routes' }
  | { kind: 'end' };

export interface SceneShot {
  /** Rides drawn, fractional: 3.4 = three rides plus 40 % of the fourth. */
  revealed: number;
  /** Courses printed in full red; the other rides fade back. Null = every ride alike. */
  highlight: string[] | null;
  /** Ride in focus (a record), index in `review.rides`; null = none. */
  spot: number | null;
  /** Camera target in sheet % (Blanmont ≈ 50/50). */
  focus: { x: number; y: number };
  /** Camera distance, in sheet units (the sheet is 10 units across). */
  distance: number;
  /** Angle from the vertical, radians (0 = looking straight down). */
  polar: number;
  /** Turn around the target, radians (0 = north up). */
  azimuth: number;
}

export const RECORD_ORDER: RecordKey[] = ['biggestPeloton', 'longest', 'toughest'];

export function buildStorySteps(review: YearReview): StoryStep[] {
  const steps: StoryStep[] = [{ kind: 'intro' }];
  const months = review.months.filter((m) => m.rides > 0);
  months.forEach((m, order) => {
    const from = review.rides.findIndex((r) => r.month === m.index);
    const to = from + review.rides.filter((r) => r.month === m.index).length;
    if (from >= 0) steps.push({ kind: 'month', month: m.index, from, to, order, of: months.length });
  });
  let order = 0;
  for (const record of RECORD_ORDER) {
    const value = review.records[record];
    if (value) steps.push({ kind: 'record', record, ride: value.ride, order: order++ });
  }
  if (review.podium.length > 0) steps.push({ kind: 'carre-vert' });
  if (review.favouriteRoutes.length > 0) steps.push({ kind: 'routes' });
  steps.push({ kind: 'end' });
  return steps;
}

const TAU = Math.PI * 2;

/** Radius of the season clock, in % of the sheet edge (about 11.8 km from Blanmont). */
export const CLOCK_RADIUS = 37;
/** Two rides the same day stand one behind the other, this far apart (sheet %). */
const SAME_DAY_STEP = 2.2;

function daysIn(year: number): number {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
}

/** Angle of a day on the clock, radians clockwise from the top (January 1st = 0, mid-day). */
export function dayAngle(isoDate: string, year: number): number {
  const t = Date.parse(`${isoDate}T12:00:00Z`);
  const day = Number.isNaN(t) ? 0 : (t - Date.UTC(year, 0, 1)) / 86_400_000;
  return (Math.min(Math.max(day, 0), daysIn(year)) / daysIn(year)) * TAU;
}

/** Angle where a month starts (1–12), and where it ends. */
export function monthSpan(month: number, year: number): [number, number] {
  const start = (Date.UTC(year, month - 1, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  const end = (Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  return [(start / daysIn(year)) * TAU, (end / daysIn(year)) * TAU];
}

/** A point of the clock in sheet % (y grows southward, like the map). */
export function clockPoint(angle: number, radius = CLOCK_RADIUS): { x: number; y: number } {
  return { x: 50 + radius * Math.sin(angle), y: 50 - radius * Math.cos(angle) };
}

export interface ClockMark {
  angle: number;
  x: number;
  y: number;
  /** Peloton of the ride against the biggest of the season, 0–1. */
  height: number;
}

/** Where each ride stands on the clock, in ride order. */
export function rideClock(review: YearReview): ClockMark[] {
  const most = Math.max(1, ...review.rides.map((r) => r.riders));
  const sameDay = new Map<string, number>();
  return review.rides.map((ride) => {
    const n = sameDay.get(ride.isoDate) ?? 0;
    sameDay.set(ride.isoDate, n + 1);
    const angle = dayAngle(ride.isoDate, review.year);
    const p = clockPoint(angle, CLOCK_RADIUS + n * SAME_DAY_STEP);
    return { angle, ...p, height: ride.riders / most };
  });
}

/** Equivalent of `angle` (mod 2π) nearest to `near`, so the camera never spins the long way round. */
function nearestTurn(angle: number, near: number): number {
  return angle + Math.round((near - angle) / TAU) * TAU;
}
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const outCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/**
 * CSS-style cubic Bézier easing (P0 = 0,0 and P3 = 1,1), solved for x by Newton steps with a
 * bisection fallback, as browsers do.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number): number => ((ay * u + by) * u + cy) * u;
  const slopeX = (u: number): number => (3 * ax * u + 2 * bx) * u + cx;
  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - x;
      if (Math.abs(err) < 1e-6) return sampleY(u);
      const d = slopeX(u);
      if (Math.abs(d) < 1e-6) break;
      u -= err / d;
    }
    let lo = 0;
    let hi = 1;
    u = x;
    for (let i = 0; i < 30; i++) {
      const v = sampleX(u);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = u;
      else hi = u;
      u = (lo + hi) / 2;
    }
    return sampleY(u);
  };
}

/**
 * Camera choreography, after the Lemo Opuscar transit-map camera moves and the video-shotcraft
 * flight curve. North stays up and the tilt never passes 65°:
 * - intro: close on Blanmont, the hub, slightly tilted;
 * - months: the frame always holds every course inked so far and the one being inked, so the
 *   camera scales out as the lines grow and no trace ever leaves the frame;
 * - records: a push-in on the course (tilt 4° → 0° in the guide, kept a little higher so the
 *   riders read);
 * - Carré Vert: the locked overview of the whole of Belgium; favourites: a low sweep over them;
 *   end: the pull-back from the country.
 * Every chapter opens on a flight from where the last one ended (asymmetric in-out curve), the
 * tilt rising mid-move as the guide's "glide to another panel".
 */
const FLIGHT = cubicBezier(0.62, 0, 0.16, 1);
/** Share of a chapter spent flying in from the previous one. */
export const FLIGHT_SHARE = 0.3;
const HOP = 0.12;
const GLIDE_TILT = 0.2;
const PUSH_IN = 0.04;
/** Steepest tilt allowed, radians from straight down (the guide's 65°). */
export const MAX_TILT = (65 * Math.PI) / 180;

/** The Place de la Féchère in Blanmont, where every course starts: the hub of the network. */
export const HUB = { x: 49.5, y: 50.36 };

/** Distance that frames a radius of `reach` sheet % (fov 32°, a little margin). */
function fit(reach: number): number {
  return Math.max(3.6, (reach / 10) * 3.9);
}

/** A box on the map, sheet %. */
export interface MapBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Belgium from its westernmost point (De Panne) to its easternmost, its north to its south. */
const BELGIUM: MapBox = (() => {
  const nw = projectToSheet(51.5051, 2.545);
  const se = projectToSheet(49.4969, 6.4083);
  return { x0: nw.x, y0: nw.y, x1: se.x, y1: se.y };
})();

interface CourseFrame {
  /** First ride on the course, index in `review.rides`: its line draws while that ride is told. */
  firstRide: number;
  box: MapBox;
}

const framesCache = new WeakMap<YearReview, Map<string, CourseFrame>>();

/** Each ridden course with the box the camera frames it by (computed once per review). */
export function courseFrames(review: YearReview): Map<string, CourseFrame> {
  const cached = framesCache.get(review);
  if (cached) return cached;
  const frames = new Map<string, CourseFrame>();
  framesCache.set(review, frames);
  review.rides.forEach((ride, i) => {
    const route = ride.routeId ? review.routes[ride.routeId] : undefined;
    if (!route || frames.has(route.id)) return;
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let k = 0; k + 1 < route.path.length; k += 2) {
      box.x0 = Math.min(box.x0, route.path[k]);
      box.x1 = Math.max(box.x1, route.path[k]);
      box.y0 = Math.min(box.y0, route.path[k + 1]);
      box.y1 = Math.max(box.y1, route.path[k + 1]);
    }
    frames.set(route.id, { firstRide: i, box });
  });
  return frames;
}

/** Camera aim and distance holding every box (and the hub, if asked) with a margin. */
export function frameBoxes(boxes: MapBox[], withHub: boolean, margin = 1.12): { focus: { x: number; y: number }; distance: number } {
  const all = withHub ? [...boxes, { x0: HUB.x, y0: HUB.y, x1: HUB.x, y1: HUB.y }] : boxes;
  if (all.length === 0) return { focus: HUB, distance: fit(12) };
  const x0 = Math.min(...all.map((b) => b.x0));
  const x1 = Math.max(...all.map((b) => b.x1));
  const y0 = Math.min(...all.map((b) => b.y0));
  const y1 = Math.max(...all.map((b) => b.y1));
  const half = Math.max(12, (x1 - x0) / 2, (y1 - y0) / 2);
  return { focus: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, distance: fit(half * margin) };
}

/** The whole of Belgium in frame. */
export const COUNTRY = frameBoxes([BELGIUM], false, 1.04);

interface Pose {
  focus: { x: number; y: number };
  distance: number;
  polar: number;
  azimuth: number;
}

/** Pose of a chapter at hold progress `h` (0–1) with `revealed` rides told, flights left out. */
function chapterPose(review: YearReview, frames: Map<string, CourseFrame>, step: StoryStep, h: number, revealed: number): Pose {
  switch (step.kind) {
    case 'intro':
      // Close on the hub, then the first breath out.
      return { focus: HUB, distance: mix(3.4, 4.4, FLIGHT(h)), polar: mix(0.55, 0.45, FLIGHT(h)), azimuth: mix(0.22, 0.05, h) };
    case 'month': {
      // Every course inked so far, and the one being inked: the frame grows with the network.
      const drawing = Math.max(step.from + 1, Math.ceil(revealed));
      const shown = [...frames.values()].filter((c) => c.firstRide < drawing).map((c) => c.box);
      const frame = frameBoxes(shown, true);
      return { focus: frame.focus, distance: frame.distance * (1 - PUSH_IN * h), polar: 0.42, azimuth: mix(0.05, -0.05, h) };
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const course = ride?.routeId ? frames.get(ride.routeId) : undefined;
      if (!course) return { focus: HUB, distance: 4.2, polar: 0.4, azimuth: mix(0.1, -0.1, h) };
      // Push-in on the course, the whole of it still in frame.
      const frame = frameBoxes([course.box], true, 1.18);
      return { focus: frame.focus, distance: frame.distance * (1 - 0.08 * h), polar: mix(0.32, 0.22, h), azimuth: mix(0.04, 0, h) };
    }
    case 'carre-vert':
      // Locked overview: the season's network in the whole country.
      return { focus: COUNTRY.focus, distance: COUNTRY.distance, polar: mix(0.12, 0, h), azimuth: 0 };
    case 'routes': {
      // Low sweep across the favourites.
      const favourites = review.favouriteRoutes.map((id) => frames.get(id)?.box).filter((b): b is MapBox => !!b);
      const frame = frameBoxes(favourites, true, 1.2);
      return { focus: frame.focus, distance: frame.distance, polar: 0.9, azimuth: mix(-0.3, 0.3, smooth(h)) };
    }
    case 'end':
      // Pull-back: the season becomes a map of the country on the table.
      return {
        focus: COUNTRY.focus,
        distance: mix(COUNTRY.distance, COUNTRY.distance * 1.25, outCubic(h)),
        polar: mix(0.21, 0, outCubic(h)),
        azimuth: mix(0.35, 0, h),
      };
  }
}

function revealedAt(review: YearReview, step: StoryStep, t: number): number {
  if (step.kind === 'intro') return 0;
  // A month's rides are told one after the other once the camera has landed, and all by 85 %.
  if (step.kind === 'month') return step.from + (step.to - step.from) * clamp01((t - 0.2) / 0.65);
  return review.rides.length;
}

export function sceneShot(review: YearReview, steps: StoryStep[], index: number, rawT: number): SceneShot {
  const i = Math.min(Math.max(index, 0), steps.length - 1);
  const step = steps[i] ?? { kind: 'intro' };
  const t = clamp01(rawT);
  const frames = courseFrames(review);
  const shared = {
    revealed: revealedAt(review, step, t),
    highlight:
      step.kind === 'record'
        ? (() => {
            const ride = review.rides[step.ride];
            return ride?.routeId && review.routes[ride.routeId] ? [ride.routeId] : [];
          })()
        : step.kind === 'routes'
          ? review.favouriteRoutes
          : null,
    spot: step.kind === 'record' ? step.ride : null,
  };

  let pose: Pose;
  if (step.kind === 'intro' || i === 0 || t >= FLIGHT_SHARE) {
    const h = step.kind === 'intro' ? t : clamp01((t - FLIGHT_SHARE) / (1 - FLIGHT_SHARE));
    pose = chapterPose(review, frames, step, h, shared.revealed);
  } else {
    // Flight from where the previous chapter ended to where this one starts.
    const from = chapterPose(review, frames, steps[i - 1], 1, revealedAt(review, steps[i - 1], 1));
    const to = chapterPose(review, frames, step, 0, shared.revealed);
    const p = FLIGHT(t / FLIGHT_SHARE);
    const lift = Math.sin(Math.PI * p);
    pose = {
      focus: { x: mix(from.focus.x, to.focus.x, p), y: mix(from.focus.y, to.focus.y, p) },
      // Distances span close-up to country: blend them on a log scale, so the zoom reads evenly.
      distance: Math.exp(mix(Math.log(from.distance), Math.log(to.distance), p)) * (1 + HOP * lift),
      polar: mix(from.polar, to.polar, p) + GLIDE_TILT * lift,
      azimuth: mix(from.azimuth, nearestTurn(to.azimuth, from.azimuth), p),
    };
  }
  return { ...shared, ...pose, polar: Math.min(MAX_TILT, Math.max(0, pose.polar)) };
}
