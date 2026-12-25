/**
 * The course of « Le Brevet » on the club's own map sheet: real roads around Blanmont, one control per village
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

export const ROUTE = data as {
  totalKm: number;
  climb: number;
  controls: Control[];
  /** Points of each leg, from control i to control i + 1. */
  legs: [number, number][][];
  /** Altitude every totalKm / (n - 1) km. */
  profile: number[];
};

const [LOW, HIGH] = [Math.min(...ROUTE.profile), Math.max(...ROUTE.profile)];
const kmStep = ROUTE.totalKm / (ROUTE.profile.length - 1);

/** SVG path of points of the sheet. */
export const pathOf = (points: readonly [number, number][]): string =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('');

export const legPath = (leg: number): string => pathOf(ROUTE.legs[leg] ?? []);
export const coursePath = (from = 0, to = ROUTE.legs.length): string => pathOf(ROUTE.legs.slice(from, to).flat());

/** Altitude at a kilometre of the course. */
export function altitudeAt(km: number): number {
  const at = Math.min(Math.max(km / kmStep, 0), ROUTE.profile.length - 1);
  const i = Math.floor(at);
  const next = ROUTE.profile[Math.min(i + 1, ROUTE.profile.length - 1)];
  return ROUTE.profile[i] + (next - ROUTE.profile[i]) * (at - i);
}

/** The altitude line between two kilometres, in a `w` × `h` frame. The scale of heights is the one of the whole course. */
export function profileLine(fromKm: number, toKm: number, w: number, h: number, samples = 60, margin = 2): [number, number][] {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const km = fromKm + ((toKm - fromKm) * i) / samples;
    const y = h - margin - ((altitudeAt(km) - LOW) / (HIGH - LOW)) * (h - margin * 2);
    return [Math.round(((w * i) / samples) * 100) / 100, Math.round(y * 100) / 100];
  });
}

/** Where a rider is on a leg, `share` from 0 to 1, in % of the sheet. */
export function pointOnLeg(leg: number, share: number): { x: number; y: number } {
  const points = ROUTE.legs[leg] ?? [];
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let left = lengths.reduce((a, b) => a + b, 0) * Math.min(Math.max(share, 0), 1);
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length > 0) {
      const t = left / length;
      return { x: points[i][0] + (points[i + 1][0] - points[i][0]) * t, y: points[i][1] + (points[i + 1][1] - points[i][1]) * t };
    }
    left -= length;
  }
  const [x, y] = points.at(-1) ?? [50, 50];
  return { x, y };
}

/** Metres climbed on a leg, from the altitude profile. */
export function climbOf(leg: number): number {
  const [from, to] = [ROUTE.controls[leg].km, ROUTE.controls[leg + 1].km];
  const n = Math.max(1, Math.round((to - from) / kmStep));
  const heights = Array.from({ length: n + 1 }, (_, i) => altitudeAt(from + ((to - from) * i) / n));
  return Math.round(heights.slice(1).reduce((sum, h, i) => sum + Math.max(0, h - heights[i]), 0));
}

/** Length of each leg on the sheet, and the share of the whole line drawn at its start. */
const LEG_LENGTHS = ROUTE.legs.map((points) =>
  points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0)
);
const LINE_LENGTH = LEG_LENGTHS.reduce((a, b) => a + b, 0);

export interface RidePoint {
  x: number;
  y: number;
  km: number;
  alt: number;
  /** Share of the drawn line already covered, 0 to 1. */
  line: number;
}

/** Where the rider is at `t`: 3 is control 3, 3.5 halfway to the next one. */
export function rideAt(t: number): RidePoint {
  const at = Math.min(Math.max(t, 0), ROUTE.legs.length);
  const leg = Math.min(Math.floor(at), ROUTE.legs.length - 1);
  const share = at - leg;
  const km = ROUTE.controls[leg].km + (ROUTE.controls[leg + 1].km - ROUTE.controls[leg].km) * share;
  const before = LEG_LENGTHS.slice(0, leg).reduce((a, b) => a + b, 0);
  return { ...pointOnLeg(leg, share), km, alt: altitudeAt(km), line: (before + LEG_LENGTHS[leg] * share) / LINE_LENGTH };
}
