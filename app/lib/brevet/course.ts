/**
 * The roads of « Le Brevet » on the club's own map sheet: real roads around Blanmont, one control per village
 * (scripts/generate-brevet-route.mjs). Positions are in % of the sheet, as in `territory.ts`.
 */
import data from '@/app/data/brevet-route.json';

export interface Control {
  name: string;
  x: number;
  y: number;
  km: number;
  alt: number;
}

export interface RouteData {
  totalKm: number;
  climb: number;
  controls: Control[];
  /** Points of each leg, from control i to control i + 1. */
  legs: [number, number][][];
  /** Altitude every totalKm / (n - 1) km. */
  profile: number[];
}

export interface RidePoint {
  x: number;
  y: number;
  km: number;
  alt: number;
  /** Share of the drawn line already covered, 0 to 1. */
  line: number;
}

/** SVG path of points of the sheet. */
export const pathOf = (points: readonly [number, number][]): string =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('');

const lengthOf = (points: readonly [number, number][]): number =>
  points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

export interface Route extends RouteData {
  legPath: (leg: number) => string;
  coursePath: (from?: number, to?: number) => string;
  /** Altitude at a kilometre of the course. */
  altitudeAt: (km: number) => number;
  /** The altitude line between two kilometres, in a `w` × `h` frame. The scale of heights is the one of the whole course. */
  profileLine: (fromKm: number, toKm: number, w: number, h: number, samples?: number, margin?: number) => [number, number][];
  /** Where a rider is on a leg, `share` from 0 to 1, in % of the sheet. */
  pointOnLeg: (leg: number, share: number) => { x: number; y: number };
  /** Metres climbed on a leg, from the altitude profile. */
  climbOf: (leg: number) => number;
  /** Where the rider is at `t`: 3 is control 3, 3.5 halfway to the next one. */
  rideAt: (t: number) => RidePoint;
}

export function makeRoute(route: RouteData): Route {
  const { controls, legs, profile, totalKm } = route;
  const [low, high] = [Math.min(...profile), Math.max(...profile)];
  const kmStep = totalKm / (profile.length - 1);
  const lengths = legs.map(lengthOf);
  const whole = lengths.reduce((a, b) => a + b, 0);

  const altitudeAt = (km: number): number => {
    const at = Math.min(Math.max(km / kmStep, 0), profile.length - 1);
    const i = Math.floor(at);
    const next = profile[Math.min(i + 1, profile.length - 1)];
    return profile[i] + (next - profile[i]) * (at - i);
  };

  const pointOnLeg = (leg: number, share: number): { x: number; y: number } => {
    const points = legs[leg] ?? [];
    let left = lengthOf(points) * Math.min(Math.max(share, 0), 1);
    for (let i = 1; i < points.length; i += 1) {
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
      const length = Math.hypot(bx - ax, by - ay);
      if (left <= length && length > 0) return { x: ax + ((bx - ax) * left) / length, y: ay + ((by - ay) * left) / length };
      left -= length;
    }
    const [x, y] = points.at(-1) ?? [50, 50];
    return { x, y };
  };

  return {
    ...route,
    altitudeAt,
    pointOnLeg,
    legPath: (leg) => pathOf(legs[leg] ?? []),
    coursePath: (from = 0, to = legs.length) => pathOf(legs.slice(from, to).flat()),
    profileLine: (fromKm, toKm, w, h, samples = 60, margin = 2) =>
      Array.from({ length: samples + 1 }, (_, i) => {
        const km = fromKm + ((toKm - fromKm) * i) / samples;
        const y = h - margin - ((altitudeAt(km) - low) / (high - low)) * (h - margin * 2);
        return [Math.round(((w * i) / samples) * 100) / 100, Math.round(y * 100) / 100];
      }),
    climbOf: (leg) => {
      const [from, to] = [controls[leg].km, controls[leg + 1].km];
      const n = Math.max(1, Math.round((to - from) / kmStep));
      const heights = Array.from({ length: n + 1 }, (_, i) => altitudeAt(from + ((to - from) * i) / n));
      return Math.round(heights.slice(1).reduce((sum, h, i) => sum + Math.max(0, h - heights[i]), 0));
    },
    rideAt: (t) => {
      const at = Math.min(Math.max(t, 0), legs.length);
      const leg = Math.min(Math.floor(at), legs.length - 1);
      const share = at - leg;
      const km = controls[leg].km + (controls[leg + 1].km - controls[leg].km) * share;
      const before = lengths.slice(0, leg).reduce((a, b) => a + b, 0);
      return { ...pointOnLeg(leg, share), km, alt: altitudeAt(km), line: (before + lengths[leg] * share) / whole };
    },
  };
}

/** The loop of the members' course. */
export const ROUTE = makeRoute(data as RouteData);
