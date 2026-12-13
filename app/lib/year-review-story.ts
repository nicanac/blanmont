import { pathCentre, type YearReview } from './year-review';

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
 * - months: aimed between Blanmont and the month's new courses, scaling out month after month
 *   from Blanmont to the whole sheet (the courses leave the sheet early, so the scale-out follows
 *   the calendar, not the reach of the lines);
 * - records: a push-in on the course (tilt 4° → 0° in the guide, kept a little higher so the
 *   riders read);
 * - Carré Vert: the locked overview; favourites: a low sweep; end: the pull-back.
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

interface CourseFrame {
  /** First ride on the course, index in `review.rides`: its line draws while that ride is told. */
  firstRide: number;
  centre: { x: number; y: number };
  /** Farthest point from its own centre, sheet %. */
  radius: number;
}

const framesCache = new WeakMap<YearReview, Map<string, CourseFrame>>();

/** Each ridden course with what the camera needs to frame it (computed once per review). */
export function courseFrames(review: YearReview): Map<string, CourseFrame> {
  const cached = framesCache.get(review);
  if (cached) return cached;
  const frames = new Map<string, CourseFrame>();
  framesCache.set(review, frames);
  review.rides.forEach((ride, i) => {
    const route = ride.routeId ? review.routes[ride.routeId] : undefined;
    if (!route || frames.has(route.id)) return;
    const centre = pathCentre(route.path);
    let radius = 0;
    for (let k = 0; k + 1 < route.path.length; k += 2) {
      radius = Math.max(radius, Math.hypot(route.path[k] - centre.x, route.path[k + 1] - centre.y));
    }
    frames.set(route.id, { firstRide: i, centre, radius: Math.min(radius, 50) });
  });
  return frames;
}

interface Pose {
  focus: { x: number; y: number };
  distance: number;
  polar: number;
  azimuth: number;
}

/** The whole sheet in frame: where the network ends up. */
const WHOLE = { focus: { x: 50, y: 50 }, distance: fit(52) };
/** First month's frame: Blanmont and its nearest villages. */
const NEAR = fit(15);

/** Pose of a chapter at hold progress `h` (0–1), flights left out. */
function chapterPose(review: YearReview, frames: Map<string, CourseFrame>, step: StoryStep, h: number): Pose {
  const whole = WHOLE;
  switch (step.kind) {
    case 'intro':
      // Close on the hub, then the first breath out.
      return { focus: HUB, distance: mix(3.4, 4.4, FLIGHT(h)), polar: mix(0.55, 0.45, FLIGHT(h)), azimuth: mix(0.22, 0.05, h) };
    case 'month': {
      const fresh = [...frames.values()].filter((c) => c.firstRide >= step.from && c.firstRide < step.to);
      const aim = fresh.length
        ? { x: fresh.reduce((sum, c) => sum + c.centre.x, 0) / fresh.length, y: fresh.reduce((sum, c) => sum + c.centre.y, 0) / fresh.length }
        : HUB;
      const progress = step.of > 1 ? step.order / (step.of - 1) : 1;
      // Slow at first, so the opening months stay close to the hub.
      const out = Math.pow(progress, 1.3);
      const pull = 0.3 * (1 - out);
      return {
        focus: { x: mix(mix(HUB.x, aim.x, pull), whole.focus.x, out), y: mix(mix(HUB.y, aim.y, pull), whole.focus.y, out) },
        distance: mix(NEAR, whole.distance, out) * (1 - PUSH_IN * h),
        polar: 0.42,
        azimuth: mix(0.05, -0.05, h),
      };
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const frame = ride?.routeId ? frames.get(ride.routeId) : undefined;
      if (!frame) return { focus: HUB, distance: 4.2, polar: 0.4, azimuth: mix(0.1, -0.1, h) };
      // Push-in on the course.
      return { focus: frame.centre, distance: fit(frame.radius * 1.1) * (1 - 0.12 * h), polar: mix(0.32, 0.22, h), azimuth: mix(0.04, 0, h) };
    }
    case 'carre-vert':
      // Locked overview: the whole network at once.
      return { focus: whole.focus, distance: whole.distance, polar: mix(0.12, 0, h), azimuth: 0 };
    case 'routes':
      // Low sweep across the favourites.
      return { focus: whole.focus, distance: whole.distance * 0.8, polar: 1, azimuth: mix(-0.35, 0.35, smooth(h)) };
    case 'end':
      // Pull-back: the season becomes a map on the table.
      return {
        focus: whole.focus,
        distance: mix(whole.distance, whole.distance * 1.35, outCubic(h)),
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
    pose = chapterPose(review, frames, step, h);
  } else {
    // Flight from where the previous chapter ended to where this one starts.
    const from = chapterPose(review, frames, steps[i - 1], 1);
    const to = chapterPose(review, frames, step, 0);
    const p = FLIGHT(t / FLIGHT_SHARE);
    const lift = Math.sin(Math.PI * p);
    pose = {
      focus: { x: mix(from.focus.x, to.focus.x, p), y: mix(from.focus.y, to.focus.y, p) },
      distance: mix(from.distance, to.distance, p) * (1 + HOP * lift),
      polar: mix(from.polar, to.polar, p) + GLIDE_TILT * lift,
      azimuth: mix(from.azimuth, nearestTurn(to.azimuth, from.azimuth), p),
    };
  }
  return { ...shared, ...pose, polar: Math.min(MAX_TILT, Math.max(0, pose.polar)) };
}
