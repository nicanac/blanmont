import { pathCentre, type YearReview } from './year-review';

/**
 * The chapters of the year-in-review page and what the 3D sheet shows for each one.
 * Pure: the view measures which chapter is on screen and how far it has scrolled (`t`, 0–1),
 * and `sceneShot` turns that into the camera, the rides inked so far and the courses in focus.
 *
 * The sheet carries the season as a clock: a ring around Blanmont, January at the top and the
 * months clockwise, one column per ride standing at its day of the year, as tall as its peloton.
 * Every ride is on the clock, with or without a course; the camera turns with the year.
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
  /** Ride whose column stands out (a record), index in `review.rides`; null = none. */
  spot: number | null;
  /** Camera target in sheet % (Blanmont = 50/50). */
  focus: { x: number; y: number };
  /** Camera distance, in sheet units (the sheet is 10 units across). */
  distance: number;
  /** Angle from the vertical, radians (0 = looking straight down). */
  polar: number;
  /** Turn around the target, radians (0 = north up). */
  azimuth: number;
  /** Day of the season on screen, as a fraction of the year (0 = 1 January): light, fog and trees follow it. */
  season: number;
}

/** Vertical exaggeration of the 3D relief: the Brabant's 164 m of relief would be flat at true scale. */
export const RELIEF_EXAGGERATION = 6;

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

const CENTRE = { x: 50, y: 50 };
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
/** Shortest way round a cycle of length 1 (the year as a fraction), so a flight never crosses the seasons backwards. */
function mixCyclic(a: number, b: number, t: number): number {
  const d = ((((b - a) % 1) + 1.5) % 1) - 0.5;
  return (((a + d * t) % 1) + 1) % 1;
}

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
 * Camera choreography, after the video-shotcraft camera cards:
 * - every chapter opens on a flight from where the last one ended, on the asymmetric in-out
 *   curve of the stop-to-stop recipe, with a 30 % pull-back hop at mid-flight so the reader sees
 *   the neighbouring months go by (0 % reads as sliding, over 50 % as an overview);
 * - then a hold: a near-static drift along the month with a slow push-in;
 * - one "freeze orbit" (52°) on the first record and one pull-back on the last chapter: at most
 *   two tension moves in the whole piece.
 */
const FLIGHT = cubicBezier(0.62, 0, 0.16, 1);
/** Share of a chapter spent flying in from the previous one. */
export const FLIGHT_SHARE = 0.3;
const HOP = 0.3;
const PUSH_IN = 0.03;
/** Freeze orbit of the first record: 52°, held a moment at the apex, then back two thirds. */
const ORBIT = (52 * Math.PI) / 180;

interface Pose {
  focus: { x: number; y: number };
  distance: number;
  polar: number;
  azimuth: number;
  /** Day of the season shown, as a fraction of the year (0 = 1 January): drives light, fog and trees. */
  season: number;
}

function orbitShape(h: number): number {
  if (h < 0.45) return smooth(h / 0.45);
  if (h < 0.62) return 1;
  return mix(1, 0.35, smooth((h - 0.62) / 0.38));
}

/** Pose of a chapter at hold progress `h` (0–1), flights left out. */
function chapterPose(review: YearReview, steps: StoryStep[], step: StoryStep, h: number): Pose {
  const { year } = review;
  const yearEnd = -TAU;
  const firstMonth = steps.find((s) => s.kind === 'month');
  const firstSpan = firstMonth?.kind === 'month' ? monthSpan(firstMonth.month, year) : [0, TAU / 12];
  const opening = -firstSpan[0] + 0.55;
  switch (step.kind) {
    case 'intro':
      // Crane down: straight above the sheet, then tipping into a high three-quarter view.
      return {
        focus: CENTRE,
        distance: mix(24, 19, FLIGHT(h)),
        polar: mix(0.12, 0.8, FLIGHT(h)),
        azimuth: mix(opening + 0.35, opening, FLIGHT(h)),
        season: firstSpan[0] / TAU,
      };
    case 'month': {
      const [start, end] = monthSpan(step.month, year);
      const angle = mix(start, end, mix(0.2, 0.8, h));
      const sector = clockPoint(angle);
      return {
        // Aimed short of the month, so the far edge of the sheet stays in frame, not the sky.
        focus: { x: mix(CENTRE.x, sector.x, 0.3), y: mix(CENTRE.y, sector.y, 0.3) },
        distance: 16 * (1 - PUSH_IN * h),
        polar: 0.8,
        azimuth: -angle,
        season: angle / TAU,
      };
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const route = ride?.routeId ? review.routes[ride.routeId] : undefined;
      const angle = ride ? dayAngle(ride.isoDate, year) : 0;
      const mark = clockPoint(angle);
      // No course: the camera comes to the column itself.
      // Pulled a third of the way back to Blanmont, so the far edge of the sheet stays in frame.
      const target = route ? pathCentre(route.path) : mark;
      const focus = { x: mix(CENTRE.x, target.x, route ? 0.65 : 0.4), y: mix(CENTRE.y, target.y, route ? 0.65 : 0.4) };
      const base = nearestTurn(-angle, yearEnd) + 0.25;
      const orbit = step.order === 0 ? orbitShape(h) : 0;
      return {
        focus,
        distance: (route ? 14 : 12) * (1 - 0.1 * orbit),
        polar: 0.74 + 0.08 * orbit,
        azimuth: base + (step.order === 0 ? ORBIT * orbit : 0.15 * h),
        season: angle / TAU,
      };
    }
    case 'carre-vert':
      // Top-down, a slow high push: the whole season at once.
      return { focus: CENTRE, distance: mix(22, 19.5, h), polar: mix(0.42, 0.34, h), azimuth: mix(yearEnd - 0.2, yearEnd - 0.35, h), season: 0.62 };
    case 'routes':
      // Half orbit around the favourites.
      return { focus: CENTRE, distance: 18.5, polar: 0.8, azimuth: mix(yearEnd - 0.35, yearEnd - 1.25, smooth(h)), season: 0.7 };
    case 'end':
      // Pull-back: out-cubic, the season shrinks to a model on the table and turns to winter.
      return {
        focus: CENTRE,
        distance: mix(14, 32, outCubic(h)),
        polar: mix(0.8, 0.2, outCubic(h)),
        azimuth: mix(yearEnd - 1.25, yearEnd - 1.45, h),
        season: mixCyclic(0.8, 0.97, h),
      };
  }
}

function revealedAt(review: YearReview, step: StoryStep, t: number): number {
  if (step.kind === 'intro') return 0;
  // A month's columns rise one after the other once the camera has landed, and are all up by 85 %.
  if (step.kind === 'month') return step.from + (step.to - step.from) * clamp01((t - 0.2) / 0.65);
  return review.rides.length;
}

export function sceneShot(review: YearReview, steps: StoryStep[], index: number, rawT: number): SceneShot {
  const i = Math.min(Math.max(index, 0), steps.length - 1);
  const step = steps[i] ?? { kind: 'intro' };
  const t = clamp01(rawT);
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
    pose = chapterPose(review, steps, step, h);
  } else {
    // Flight from where the previous chapter ended to where this one starts.
    const from = chapterPose(review, steps, steps[i - 1], 1);
    const to = chapterPose(review, steps, step, 0);
    const p = FLIGHT(t / FLIGHT_SHARE);
    const hop = 1 + HOP * Math.sin(Math.PI * p);
    pose = {
      focus: { x: mix(from.focus.x, to.focus.x, p), y: mix(from.focus.y, to.focus.y, p) },
      distance: mix(from.distance, to.distance, p) * hop,
      polar: mix(from.polar, to.polar, p),
      azimuth: mix(from.azimuth, nearestTurn(to.azimuth, from.azimuth), p),
      season: mixCyclic(from.season, to.season, p),
    };
  }
  return { ...shared, ...pose };
}
