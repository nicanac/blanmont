import { pathCentre, type YearReview } from './year-review';

/**
 * The chapters of the year-in-review page and what the 3D sheet shows for each one.
 * Pure: the view measures which chapter is on screen and how far it has scrolled (`t`, 0–1),
 * and `sceneShot` turns that into the camera, the rides inked so far and the courses in focus.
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
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Average centre of the drawable courses ridden in [from, to), pulled halfway back to Blanmont. */
function ridesCentre(review: YearReview, from: number, to: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let n = 0;
  for (let i = from; i < to; i++) {
    const route = review.rides[i]?.routeId ? review.routes[review.rides[i].routeId!] : undefined;
    if (!route) continue;
    const c = pathCentre(route.path);
    x += c.x;
    y += c.y;
    n++;
  }
  if (n === 0) return CENTRE;
  return { x: mix(CENTRE.x, x / n, 0.5), y: mix(CENTRE.y, y / n, 0.5) };
}

export function sceneShot(review: YearReview, steps: StoryStep[], index: number, rawT: number): SceneShot {
  const step = steps[Math.min(Math.max(index, 0), steps.length - 1)] ?? { kind: 'intro' };
  const t = clamp01(rawT);
  const all = review.rides.length;

  switch (step.kind) {
    case 'intro':
      return {
        revealed: 0,
        highlight: null,
        focus: CENTRE,
        distance: mix(18, 12.5, smooth(t)),
        polar: mix(0.2, 0.85, smooth(t)),
        azimuth: mix(0, -0.45, smooth(t)),
      };
    case 'month': {
      const p = (step.order + t) / Math.max(1, step.of);
      return {
        // A month is fully inked by 80 % of its chapter, so the reader sees it complete.
        revealed: step.from + (step.to - step.from) * clamp01(t / 0.8),
        highlight: null,
        focus: ridesCentre(review, step.from, step.to),
        distance: 9.5,
        polar: 0.92,
        azimuth: mix(-0.45, 0.95, p),
      };
    }
    case 'record': {
      const ride = review.rides[step.ride];
      const route = ride?.routeId ? review.routes[ride.routeId] : undefined;
      return {
        revealed: all,
        highlight: route ? [route.id] : [],
        focus: route ? pathCentre(route.path) : CENTRE,
        distance: route ? 6.2 : 9,
        polar: 0.98,
        azimuth: 1.15 + step.order * 0.22 + t * 0.12,
      };
    }
    case 'carre-vert':
      return {
        revealed: all,
        highlight: null,
        focus: CENTRE,
        distance: 12,
        polar: 0.7,
        azimuth: mix(1.7, 2.0, t),
      };
    case 'routes':
      return {
        revealed: all,
        highlight: review.favouriteRoutes,
        focus: CENTRE,
        distance: 10.5,
        polar: 0.8,
        azimuth: mix(2.0, 2.3, t),
      };
    case 'end':
      return {
        revealed: all,
        highlight: null,
        focus: CENTRE,
        distance: mix(12, 19, smooth(t)),
        polar: mix(0.7, 0.12, smooth(t)),
        azimuth: mix(2.3, Math.PI * 2, smooth(t)),
      };
  }
}
