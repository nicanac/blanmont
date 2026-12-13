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

export function sceneShot(review: YearReview, steps: StoryStep[], index: number, rawT: number): SceneShot {
  const step = steps[Math.min(Math.max(index, 0), steps.length - 1)] ?? { kind: 'intro' };
  const t = clamp01(rawT);
  const all = review.rides.length;
  const { year } = review;
  // The camera stands across the clock from the day it looks at (azimuth = −angle), so the
  // month in view is upright at the back of the sheet and the year turns clockwise.
  const firstMonth = steps.find((s) => s.kind === 'month');
  const opening = firstMonth?.kind === 'month' ? -monthSpan(firstMonth.month, year)[0] : 0;
  const yearEnd = -TAU;

  switch (step.kind) {
    case 'intro':
      return {
        revealed: 0,
        highlight: null,
        spot: null,
        focus: CENTRE,
        distance: mix(21, 18, smooth(t)),
        polar: mix(0.18, 0.82, smooth(t)),
        azimuth: mix(0.3, opening, smooth(t)),
      };
    case 'month': {
      const [start, end] = monthSpan(step.month, year);
      const angle = mix(start, end, t);
      const sector = clockPoint(angle);
      return {
        // A month is fully inked by 80 % of its chapter, so the reader sees it complete.
        revealed: step.from + (step.to - step.from) * clamp01(t / 0.8),
        highlight: null,
        spot: null,
        focus: { x: mix(CENTRE.x, sector.x, 0.55), y: mix(CENTRE.y, sector.y, 0.55) },
        distance: 16.5,
        polar: 0.86,
        azimuth: -angle,
      };
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const route = ride?.routeId ? review.routes[ride.routeId] : undefined;
      const angle = ride ? dayAngle(ride.isoDate, year) : 0;
      const mark = clockPoint(angle);
      // No course: the camera comes to the column itself.
      const focus = route ? pathCentre(route.path) : { x: mix(CENTRE.x, mark.x, 0.6), y: mix(CENTRE.y, mark.y, 0.6) };
      return {
        revealed: all,
        highlight: route ? [route.id] : [],
        spot: step.ride,
        focus,
        distance: route ? 14 : 12,
        polar: 0.86,
        azimuth: nearestTurn(-angle, yearEnd) + 0.25 + t * 0.15,
      };
    }
    case 'carre-vert':
      return {
        revealed: all,
        highlight: null,
        spot: null,
        focus: CENTRE,
        distance: 21,
        polar: 0.72,
        azimuth: mix(yearEnd - 0.2, yearEnd - 0.45, t),
      };
    case 'routes':
      return {
        revealed: all,
        highlight: review.favouriteRoutes,
        spot: null,
        focus: CENTRE,
        distance: 18.5,
        polar: 0.82,
        azimuth: mix(yearEnd - 0.45, yearEnd - 0.7, t),
      };
    case 'end':
      return {
        revealed: all,
        highlight: null,
        spot: null,
        focus: CENTRE,
        distance: mix(21, 25, smooth(t)),
        polar: mix(0.72, 0.16, smooth(t)),
        azimuth: mix(yearEnd - 0.7, yearEnd - 0.9, smooth(t)),
      };
  }
}
