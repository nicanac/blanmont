/**
 * Safety charter, « Les annonces du peloton »: the demo of each signal, drawn in code (oil-motion,
 * baked-video route, frames rendered by `render-frames.tsx`).
 *
 * A frame is two panels on one 320×160 sheet:
 * - left, the rider who gives the signal, seen from the side (the outfit guide's own rider,
 *   `RideScene`, in the club jersey), pedalling; the near arm makes the gesture and the call is
 *   drawn as voice arcs (no baked text: the call is printed beside the video);
 * - right, the group from above (map plan): what the riders do when the signal comes down the line.
 *
 * Every clip is a closed loop: crank turns, wheel turns, road dashes and road objects all come back
 * to their start at u = 1 (`sceneState(id, 1)` equals `sceneState(id, 0)`, tested), so the video
 * loops without a seam. `sceneState` holds the numbers, `frameSvg` only draws them.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import palettes from '@/motion/outfit-dress/palette.json';
import { RideScene } from '@/app/components/outfit/OutfitRide';
import {
  CRANK_START,
  FOREARM,
  GEAR,
  HOODS,
  UPPER_ARM,
  cruisePose,
  solveJoint,
  type Pt,
  type RidePose,
} from '@/app/components/outfit/ride-pose';

export const FPS = 30;
export const WIDTH = 960; // 480 CSS px × DPR 2
export const HEIGHT = 480; // 2:1
export type Theme = 'day' | 'night';

export const SIGNAL_IDS = [
  'trou',
  'obstacle',
  'ralentissement',
  'voiture-face',
  'voiture-arriere',
  'file',
  'carrefour',
  'relais',
] as const;
export type SignalId = (typeof SIGNAL_IDS)[number];

/* ── Maths ─────────────────────────────────────────────────────────────────────────────────── */

const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
const smooth = (t: number): number => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
/** 0 before `a`, eases to 1 by `b`, holds, eases back to 0 between `c` and `d`. */
export const envelope = (u: number, a: number, b: number, c: number, d: number): number =>
  smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)));
const mod = (v: number, m: number): number => ((v % m) + m) % m;
const f2 = (v: number): string => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2));

/* ── Per-signal plan ───────────────────────────────────────────────────────────────────────── */

type Gesture =
  | 'point-down'
  | 'behind-back'
  | 'arm-up'
  | 'hoods'
  | 'shout'
  | 'index-up'
  | 'arm-forward'
  | 'elbow-flick';

interface GestureWindow {
  gesture: Gesture;
  /** envelope(u, a, b, c, d): raise a→b, hold, lower c→d. */
  at: [number, number, number, number];
}

interface SignalPlan {
  frames: number;
  /** Crank turns per loop: a multiple of 5, so the wheels (gear 2.6, 16 spokes) loop too. */
  turns: number;
  /** Road scrolled in the plan per loop (units): a multiple of the dash period (12). */
  road: number;
  /** Speed 0…1 over the loop (1 = cruising). */
  speed: (u: number) => number;
  gestures: GestureWindow[];
  /** Frame shown as the still (reduced motion, poster): the gesture at its clearest. */
  poster: number;
}

const DASH = 12;
const cruise = (): number => 1;

export const PLANS: Record<SignalId, SignalPlan> = {
  trou: {
    frames: 96,
    turns: 5,
    road: 216,
    speed: cruise,
    gestures: [{ gesture: 'point-down', at: [0.1, 0.2, 0.62, 0.72] }],
    poster: 38,
  },
  obstacle: {
    frames: 96,
    turns: 5,
    road: 216,
    speed: cruise,
    gestures: [{ gesture: 'behind-back', at: [0.08, 0.18, 0.55, 0.65] }],
    poster: 30,
  },
  ralentissement: {
    frames: 120,
    turns: 5,
    road: 216,
    speed: (u) => 1 - 0.7 * envelope(u, 0.2, 0.42, 0.6, 0.85),
    gestures: [{ gesture: 'arm-up', at: [0.1, 0.2, 0.62, 0.74] }],
    poster: 48,
  },
  'voiture-face': {
    frames: 96,
    turns: 5,
    road: 216,
    speed: cruise,
    gestures: [{ gesture: 'hoods', at: [0.12, 0.2, 0.62, 0.72] }],
    poster: 40,
  },
  'voiture-arriere': {
    frames: 96,
    turns: 5,
    road: 216,
    speed: cruise,
    gestures: [{ gesture: 'shout', at: [0.08, 0.14, 0.45, 0.55] }],
    poster: 24,
  },
  file: {
    frames: 120,
    turns: 5,
    road: 264,
    speed: cruise,
    gestures: [{ gesture: 'index-up', at: [0.04, 0.12, 0.4, 0.5] }],
    poster: 30,
  },
  carrefour: {
    frames: 150,
    turns: 5,
    road: 372,
    speed: (u) => 1 - envelope(u, 0.46, 0.54, 0.6, 0.68),
    gestures: [
      { gesture: 'arm-forward', at: [0.04, 0.1, 0.24, 0.3] },
      { gesture: 'arm-up', at: [0.36, 0.44, 0.62, 0.7] },
    ],
    poster: 24,
  },
  relais: {
    frames: 120,
    turns: 5,
    road: 264,
    speed: cruise,
    gestures: [{ gesture: 'elbow-flick', at: [0.06, 0.1, 0.26, 0.3] }],
    poster: 20,
  },
};

/** Distance covered by u (∫speed), normalised so that it is 1 at u = 1. */
function makeProgress(plan: SignalPlan): (u: number) => number {
  const steps = 600;
  const table = [0];
  for (let i = 1; i <= steps; i += 1) {
    const a = (i - 1) / steps;
    const b = i / steps;
    table.push(table[i - 1] + ((plan.speed(a) + plan.speed(b)) / 2) * (1 / steps));
  }
  const total = table[steps];
  return (u: number): number => {
    const x = clamp(u) * steps;
    const i = Math.min(steps - 1, Math.floor(x));
    return lerp(table[i], table[i + 1], x - i) / total;
  };
}

/* ── Plan view (right panel) ───────────────────────────────────────────────────────────────── */

export const PLAN = { left: 140, right: 320, top: 0, bottom: 160 } as const;
const ROAD = { left: 180, right: 280, centre: 230 };
const NARROW = { left: 196, right: 270 };
const FILE_RIGHT = 262;
const FILE_LEFT = 246;
const LEAD_Y = 56;
const PLAN_ZOOM = 1.35;
const PAIR_GAP = 20;

export interface Rider {
  x: number;
  y: number;
  /** 1 = the rider giving the signal (Route Red). */
  signal: number;
  /** Relay pulse 0…1 (a ring that grows and fades), 0 = none. */
  pulse: number;
}

export interface RoadObject {
  kind: 'pothole' | 'parked-car' | 'car-down' | 'car-up' | 'car-left' | 'narrowing' | 'junction';
  x: number;
  y: number;
}

export interface SceneState {
  id: SignalId;
  u: number;
  /** Crank angle, kept in [0, 2π). */
  crank: number;
  speed: number;
  /** Road travel in the side view, kept modulo its loop (dashes 14, speed marks 340/9). */
  travel: number;
  /** Plan road scroll, modulo the dash period. */
  dash: number;
  /** Plan y the zoom is centred on. */
  focusY: number;
  narrowRoad: boolean;
  riders: Rider[];
  objects: RoadObject[];
  /** Near hand target and how far the gesture is raised (0 hoods … 1 held). */
  gesture: Gesture | null;
  raise: number;
  /** A small periodic motion while the gesture is held (jab, wave, flick), −1…1. */
  beat: number;
  /** Voice arcs strength 0…1. */
  voice: number;
}

/** Side-view road travel per loop: a multiple of the dash period (14) and of 340/9 (speed marks). */
const SIDE_TRAVEL = 2380;

/** Wraps a road object (world position w scrolled by s) into [-40, road - 40): seamless loops. */
const wrap = (w: number, scroll: number, road: number): number => mod(w + scroll + 40, road) - 40;

function doubleFile(): Rider[] {
  const riders: Rider[] = [];
  for (let k = 0; k < 4; k += 1) {
    riders.push({ x: FILE_RIGHT, y: LEAD_Y + PAIR_GAP * k, signal: 0, pulse: 0 });
    riders.push({ x: FILE_LEFT, y: LEAD_Y + PAIR_GAP * k, signal: 0, pulse: 0 });
  }
  return riders;
}

/** A ring that runs down the line: rider i pulses from `start + i·step` for `len`. */
const relay = (u: number, start: number, len = 0.1): number =>
  u >= start && u <= start + len ? (u - start) / len : 0;

export function sceneState(id: SignalId, u: number): SceneState {
  const plan = PLANS[id];
  const progress = makeProgress(plan);
  const s = progress(u);
  const scroll = plan.road * s;
  const speed = plan.speed(u);
  const crank = mod(CRANK_START + 2 * Math.PI * plan.turns * s, 2 * Math.PI);
  const travel = mod(SIDE_TRAVEL * s, SIDE_TRAVEL);

  let gesture: Gesture | null = null;
  let raise = 0;
  for (const g of plan.gestures) {
    const e = envelope(u, ...g.at);
    if (e > raise) {
      raise = e;
      gesture = g.gesture;
    }
  }
  const held = raise > 0.98;
  let beat = 0;
  let voice = 0;
  let riders = doubleFile();
  const objects: RoadObject[] = [];
  let narrowRoad = false;

  switch (id) {
    case 'trou': {
      const y = wrap(-14, scroll, plan.road);
      objects.push({ kind: 'pothole', x: FILE_RIGHT, y });
      beat = held ? Math.sin(2 * Math.PI * 8 * u) : 0;
      voice = raise;
      riders = riders.map((r, i) => {
        // The hole comes down the road: the rider starts moving over while it is still ahead.
        const near = Math.exp(-(((y - r.y + 3) / 13) ** 2));
        const k = Math.floor(i / 2);
        return {
          ...r,
          x: r.x - (r.x === FILE_RIGHT ? 11 : 5) * near,
          signal: i === 0 ? 1 : 0,
          pulse: relay(u, 0.24 + 0.06 * k),
        };
      });
      break;
    }
    case 'obstacle': {
      const y = wrap(-44.8, scroll, plan.road);
      objects.push({ kind: 'parked-car', x: 273, y });
      beat = held ? Math.sin(2 * Math.PI * 7 * u) : 0;
      voice = raise;
      riders = riders.map((r, i) => {
        const ahead = r.y - (y + 22); // car still ahead (above) of the rider
        const behind = y - r.y; // car already passed (below)
        const shift = smooth((35 - ahead) / 25) * smooth((25 - behind) / 20);
        const k = Math.floor(i / 2);
        return {
          ...r,
          x: r.x - 13 * shift,
          signal: i === 0 ? 1 : 0,
          pulse: relay(u, 0.2 + 0.06 * k),
        };
      });
      break;
    }
    case 'ralentissement': {
      voice = raise;
      riders = riders.map((r, i) => {
        const k = Math.floor(i / 2);
        // The accordion: each pair closes on the one ahead a little later than the one before.
        const close = envelope(u, 0.22 + 0.05 * k, 0.42 + 0.05 * k, 0.62, 0.86);
        return {
          ...r,
          y: LEAD_Y + PAIR_GAP * k * (1 - 0.32 * close),
          signal: i === 0 ? 1 : 0,
          pulse: relay(u, 0.2 + 0.06 * k),
        };
      });
      break;
    }
    case 'voiture-face': {
      narrowRoad = true;
      voice = raise;
      const on = u > 0.18 && u < 0.78;
      if (on) objects.push({ kind: 'car-down', x: 213, y: -34 + 330 * (u - 0.18) });
      const tight = envelope(u, 0.18, 0.3, 0.62, 0.74);
      riders = riders.map((r, i) => {
        const k = Math.floor(i / 2);
        const right = r.x === FILE_RIGHT;
        const x = right ? lerp(252, 258, tight) : lerp(238, 246, tight);
        return { ...r, x, signal: i === 0 ? 1 : 0, pulse: relay(u, 0.2 + 0.06 * k) };
      });
      break;
    }
    case 'voiture-arriere': {
      voice = raise;
      const on = u > 0.34 && u < 0.9;
      if (on) objects.push({ kind: 'car-up', x: 212, y: 178 - 400 * (u - 0.34) });
      const tight = envelope(u, 0.22, 0.34, 0.7, 0.82);
      riders = riders.map((r, i) => {
        const k = Math.floor(i / 2);
        const right = r.x === FILE_RIGHT;
        // The alert climbs the line: the tail pair first.
        return {
          ...r,
          x: right ? r.x : r.x + 7 * tight,
          signal: i === 7 ? 1 : 0,
          pulse: relay(u, 0.1 + 0.06 * (3 - k)),
        };
      });
      break;
    }
    case 'file': {
      voice = raise;
      // Road works close the left half: they reach the lead (u ≈ 0.19) once the line is formed,
      // and pass the tail (u ≈ 0.74) before the pairs re-form.
      const top = wrap(-58, scroll, plan.road);
      objects.push({ kind: 'narrowing', x: 0, y: top });
      const single = envelope(u, 0.06, 0.2, 0.75, 0.92);
      riders = riders.map((r, i) => {
        const k = Math.floor(i / 2);
        const right = r.x === FILE_RIGHT;
        const slot = right ? 2 * k : 2 * k + 1;
        // One rider every 13.5 units; the camera stays on the group, so the line is centred.
        const target = { x: 264, y: LEAD_Y - 20 + 13.5 * slot };
        const p = lerpPt({ x: r.x, y: r.y }, target, single);
        return { ...r, x: p.x, y: p.y, signal: i === 0 ? 1 : 0, pulse: relay(u, 0.06 + 0.05 * k) };
      });
      break;
    }
    case 'carrefour': {
      voice = raise;
      // Junction A crosses the lead at u = 0.2 (clear), junction B stops the group at its line.
      const sAt = (v: number): number => plan.road * progress(v);
      objects.push({ kind: 'junction', x: 0, y: wrap(LEAD_Y - sAt(0.2), scroll, plan.road) });
      objects.push({ kind: 'junction', x: 1, y: wrap(LEAD_Y - 23 - sAt(0.57), scroll, plan.road) });
      if (u > 0.47 && u < 0.67) {
        const yB = wrap(LEAD_Y - 23 - sAt(0.57), scroll, plan.road);
        objects.push({ kind: 'car-left', x: lerp(336, 124, (u - 0.47) / 0.2), y: yB - 6 });
      }
      riders = riders.map((r, i) => {
        const k = Math.floor(i / 2);
        const pulse = Math.max(relay(u, 0.08 + 0.05 * k), relay(u, 0.42 + 0.05 * k));
        return { ...r, signal: i === 0 ? 1 : 0, pulse };
      });
      break;
    }
    case 'relais': {
      voice = raise;
      beat = held ? Math.max(0, Math.sin(2 * Math.PI * 6 * u)) : 0;
      // A single line of five: the lead pulls off left, drifts to the tail, the others move up.
      const slots = [0, 1, 2, 3, 4];
      const pull = envelope(u, 0.24, 0.34, 0.8, 0.92); // out to the left lane, then back in
      const drift = smooth((u - 0.32) / 0.5); // the ex-lead's way back, 0 → 4 slots
      const moveUp = smooth((u - 0.34) / 0.4);
      riders = slots.map((slot) => {
        if (slot === 0) {
          return {
            x: lerp(262, 244, pull),
            y: LEAD_Y + 14 * 4 * drift,
            signal: 1 - smooth((u - 0.4) / 0.2),
            pulse: 0,
          };
        }
        const y = LEAD_Y + 14 * (slot - moveUp);
        return { x: 262, y, signal: slot === 1 ? smooth((u - 0.8) / 0.2) : 0, pulse: 0 };
      });
      break;
    }
  }

  return {
    id,
    u,
    crank,
    speed,
    travel,
    dash: mod(scroll, DASH),
    // The plan zooms around the group; at the junction it looks further ahead, to the crossing.
    focusY: id === 'carrefour' ? 66 : 80,
    narrowRoad,
    riders,
    objects,
    gesture,
    raise,
    beat,
    voice,
  };
}

/* ── Rider panel (left): pose with the gesture ─────────────────────────────────────────────── */

/** Where the near hand goes for a gesture (pose coordinates, the outfit guide's 150×225 sheet). */
function gestureHand(
  g: Gesture,
  pose: RidePose,
  beat: number
): { hand: Pt; finger: Pt | null; palm: boolean } {
  const S = pose.shoulder;
  const H = pose.head;
  switch (g) {
    case 'point-down':
      // Straight down beside the bike, below the bar: the finger shows the hole on the road.
      return {
        hand: { x: S.x + 12, y: S.y + 47 + 1.4 * beat },
        finger: { x: 0.25, y: 1 },
        palm: false,
      };
    case 'behind-back': {
      const base = { x: pose.hip.x + 16 * pose.back.x, y: pose.hip.y + 16 * pose.back.y };
      const out = { x: pose.back.y, y: -pose.back.x }; // normal to the back, outward (up and back)
      const wave = 2.6 * beat;
      return {
        hand: {
          x: base.x + 5 * out.x + wave * pose.back.x,
          y: base.y + 5 * out.y + wave * pose.back.y,
        },
        finger: { x: out.x + 0.35 * beat * pose.back.x, y: out.y + 0.35 * beat * pose.back.y },
        palm: true,
      };
    }
    case 'arm-up':
      return { hand: { x: S.x + 5, y: S.y - 46 }, finger: { x: 0.06, y: -1 }, palm: true };
    case 'index-up':
      return { hand: { x: H.x - 1, y: H.y - 24 }, finger: { x: 0, y: -1 }, palm: false };
    case 'arm-forward':
      return { hand: { x: S.x + 46, y: S.y - 3 }, finger: { x: 1, y: 0.04 }, palm: true };
    default:
      return { hand: HOODS, finger: null, palm: false };
  }
}

function gesturePose(state: SceneState): {
  pose: RidePose;
  finger: Pt | null;
  palm: boolean;
  elbowFlick: number;
} {
  const pose = cruisePose(state.crank, state.speed, state.travel);
  if (!state.gesture || state.raise <= 0) return { pose, finger: null, palm: false, elbowFlick: 0 };
  const g = gestureHand(state.gesture, pose, state.beat);
  const hand = lerpPt(HOODS, g.hand, state.raise);
  let joint = solveJoint(pose.shoulder, hand, UPPER_ARM, FOREARM, 1);
  let elbowFlick = 0;
  if (state.gesture === 'elbow-flick') {
    elbowFlick = state.raise * state.beat;
    joint = { x: joint.x - 2 * elbowFlick, y: joint.y + 5 * elbowFlick };
  }
  return {
    pose: { ...pose, nearArm: { root: pose.shoulder, joint, end: hand } },
    finger: g.finger && state.raise > 0.6 ? g.finger : null,
    palm: g.palm,
    elbowFlick,
  };
}

/* ── Inks ──────────────────────────────────────────────────────────────────────────────────── */

const PLAN_INKS = {
  day: {
    verge: '#dcebcf',
    road: '#fbfbf8',
    edge: '#5c6069',
    rider: '#16181b',
    signal: '#d63535',
    car: '#1f6fbf',
    hole: '#b0703b',
    line: '#dcddd4',
    halo: '#ffffff',
  },
  night: {
    verge: '#1c2228',
    road: '#0d1013',
    edge: '#9aa3ad',
    rider: '#eef1f4',
    signal: '#ff7b72',
    car: '#9cc6ec',
    hole: '#ddb088',
    line: '#28303a',
    halo: '#151a1f',
  },
} as const;

/* ── Drawing ───────────────────────────────────────────────────────────────────────────────── */

const RIDER_PANEL = { x: 4, y: 0, width: 132, height: 160, viewBox: '0 26 150 182' };

function riderMark(r: Rider, ink: (typeof PLAN_INKS)[Theme]): string {
  const colour = r.signal > 0.5 ? ink.signal : ink.rider;
  const ring =
    r.pulse > 0
      ? `<circle cx="${f2(r.x)}" cy="${f2(r.y)}" r="${f2(3 + 8 * r.pulse)}" fill="none" stroke="${ink.signal}" stroke-width="0.9" stroke-opacity="${f2(1 - r.pulse)}"/>`
      : '';
  // Seen from above: a bike and rider as one short capsule, head dot at the front.
  // 10.7 units long (head top y − 4.7 to wheel y + 6): pairs and files never come closer than 12.
  return `${ring}<rect x="${f2(r.x - 1.7)}" y="${f2(r.y - 2)}" width="3.4" height="8" rx="1.7" fill="${colour}"/><circle cx="${f2(r.x)}" cy="${f2(r.y - 3)}" r="1.7" fill="${colour}" stroke="${ink.halo}" stroke-width="0.6"/>`;
}

function car(x: number, y: number, ink: (typeof PLAN_INKS)[Theme], horizontal = false): string {
  const w = horizontal ? 22 : 12;
  const h = horizontal ? 12 : 22;
  return `<rect x="${f2(x - w / 2)}" y="${f2(y - h / 2)}" width="${w}" height="${h}" rx="2.5" fill="${ink.car}"/><rect x="${f2(x - w / 2 + (horizontal ? 5 : 2))}" y="${f2(y - h / 2 + (horizontal ? 2 : 5))}" width="${horizontal ? 7 : 8}" height="${horizontal ? 8 : 6}" rx="1" fill="${ink.halo}" fill-opacity="0.55"/>`;
}

function planSvg(state: SceneState, theme: Theme): string {
  const ink = PLAN_INKS[theme];
  const road = state.narrowRoad ? NARROW : ROAD;
  const parts: string[] = [];
  parts.push(
    `<rect x="${road.left}" y="0" width="${road.right - road.left}" height="160" fill="${ink.road}"/>`
  );

  // Road edges and, on a two-lane road, the dashed centre line scrolling under the group.
  parts.push(
    `<path d="M${road.left} 0V160M${road.right} 0V160" stroke="${ink.edge}" stroke-width="1"/>`
  );
  if (!state.narrowRoad) {
    parts.push(
      `<path d="M${ROAD.centre} ${f2(state.dash - DASH)}V172" stroke="${ink.edge}" stroke-width="0.9" stroke-dasharray="6 6"/>`
    );
  }

  // Junctions, over the main road (its edges and centre line stop there): a side road crossing,
  // and on the second one a give-way line across the group's lane.
  for (const o of state.objects.filter((ob) => ob.kind === 'junction')) {
    parts.push(
      `<rect x="${PLAN.left}" y="${f2(o.y - 13)}" width="${PLAN.right - PLAN.left}" height="26" fill="${ink.road}"/>`
    );
    parts.push(
      `<path d="M${PLAN.left} ${f2(o.y - 13)}H${road.left}M${road.right} ${f2(o.y - 13)}H${PLAN.right}M${PLAN.left} ${f2(o.y + 13)}H${road.left}M${road.right} ${f2(o.y + 13)}H${PLAN.right}" stroke="${ink.edge}" stroke-width="0.8"/>`
    );
    if (o.x === 1) {
      // Give-way line (dashes and shark teeth) across the group's lane.
      parts.push(
        `<path d="M${ROAD.centre} ${f2(o.y + 15)}H${ROAD.right}" stroke="${ink.edge}" stroke-width="1.2" stroke-dasharray="3 2"/>`
      );
      for (let x = ROAD.centre + 4; x < ROAD.right - 2; x += 8) {
        parts.push(`<path d="M${x} ${f2(o.y + 17)}l3 4l3 -4z" fill="${ink.edge}"/>`);
      }
    }
  }

  for (const o of state.objects) {
    if (o.kind === 'pothole') {
      parts.push(
        `<ellipse cx="${f2(o.x)}" cy="${f2(o.y)}" rx="6" ry="4" fill="${ink.hole}" fill-opacity="0.35" stroke="${ink.hole}" stroke-width="0.8"/>`
      );
    } else if (o.kind === 'parked-car') {
      parts.push(car(o.x, o.y + 11, ink));
    } else if (o.kind === 'car-down' || o.kind === 'car-up') {
      parts.push(car(o.x, o.y, ink));
    } else if (o.kind === 'car-left') {
      parts.push(car(o.x, o.y, ink, true));
    } else if (o.kind === 'narrowing') {
      // Road works: the left half is closed for 40 units, the lane stays open for one file.
      parts.push(
        `<rect x="${ROAD.left}" y="${f2(o.y)}" width="${248 - ROAD.left}" height="40" fill="${ink.hole}" fill-opacity="0.18" stroke="${ink.hole}" stroke-width="0.9"/>`
      );
      for (let x = ROAD.left + 6; x < 248; x += 10) {
        parts.push(
          `<path d="M${x} ${f2(o.y + 40)}l5 -40" stroke="${ink.hole}" stroke-width="0.7"/>`
        );
      }
    }
  }

  for (const r of state.riders) parts.push(riderMark(r, ink));
  // The plan is drawn at 1.35× around the group, so the riders read at phone size.
  const zoom = `translate(${ROAD.centre} 80) scale(${PLAN_ZOOM}) translate(${-ROAD.centre} ${-state.focusY})`;
  return `<g clip-path="url(#plan-clip)"><rect x="${PLAN.left}" y="0" width="${PLAN.right - PLAN.left}" height="160" fill="${ink.verge}"/><g transform="${zoom}">${parts.join('')}</g></g>`;
}

function voiceArcs(pose: RidePose, voice: number, u: number, colour: string): string {
  if (voice <= 0.02) return '';
  const c = { x: pose.head.x + 9.5, y: pose.head.y + 3 };
  const arcs: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const r = 3.5 + 3.2 * i;
    const a = (35 * Math.PI) / 180;
    const pulse = 0.55 + 0.45 * Math.sin(2 * Math.PI * (5 * u - i / 3));
    arcs.push(
      `<path d="M${f2(c.x + r * Math.cos(-a))} ${f2(c.y + r * Math.sin(-a))}A${f2(r)} ${f2(r)} 0 0 1 ${f2(c.x + r * Math.cos(a))} ${f2(c.y + r * Math.sin(a))}" fill="none" stroke="${colour}" stroke-width="1.3" stroke-linecap="round" stroke-opacity="${f2(voice * pulse)}"/>`
    );
  }
  return arcs.join('');
}

function handMarks(pose: RidePose, finger: Pt | null, palm: boolean, theme: Theme): string {
  if (!finger) return '';
  const p = palettes[theme];
  const h = pose.nearArm.end;
  const len = Math.hypot(finger.x, finger.y) || 1;
  const d = { x: finger.x / len, y: finger.y / len };
  const angles = palm ? [-0.42, -0.14, 0.14, 0.42] : [0];
  const marks: string[] = [];
  for (const a of angles) {
    const dir = {
      x: d.x * Math.cos(a) - d.y * Math.sin(a),
      y: d.x * Math.sin(a) + d.y * Math.cos(a),
    };
    const reach = palm ? 4.4 : 8;
    const from = { x: h.x + 3.4 * dir.x, y: h.y + 3.4 * dir.y };
    const to = { x: h.x + (3.4 + reach) * dir.x, y: h.y + (3.4 + reach) * dir.y };
    marks.push(
      `<path d="M${f2(from.x)} ${f2(from.y)}L${f2(to.x)} ${f2(to.y)}" stroke="${p.ink}" stroke-width="2.5" stroke-linecap="round"/>`
    );
    marks.push(
      `<path d="M${f2(from.x)} ${f2(from.y)}L${f2(to.x)} ${f2(to.y)}" stroke="${p.paper}" stroke-width="1.5" stroke-linecap="round"/>`
    );
  }
  return marks.join('');
}

function emphasis(state: SceneState, pose: RidePose, elbowFlick: number, theme: Theme): string {
  const red = PLAN_INKS[theme].signal;
  if (state.gesture === 'hoods' && state.raise > 0.02) {
    // « Voiture en face »: no gesture, both hands stay on the hoods.
    const pulse = 0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * state.u);
    return `<circle cx="${HOODS.x}" cy="${HOODS.y}" r="7.5" fill="none" stroke="${red}" stroke-width="1.6" stroke-opacity="${f2(state.raise * pulse)}"/>`;
  }
  if (state.gesture === 'elbow-flick' && elbowFlick > 0.05) {
    const j = pose.nearArm.joint;
    return [0, 1, 2]
      .map((i) => {
        const a = ((150 + 30 * i) * Math.PI) / 180;
        return `<path d="M${f2(j.x + 5 * Math.cos(a))} ${f2(j.y + 5 * Math.sin(a))}L${f2(j.x + 9 * Math.cos(a))} ${f2(j.y + 9 * Math.sin(a))}" stroke="${red}" stroke-width="1.1" stroke-linecap="round" stroke-opacity="${f2(elbowFlick)}"/>`;
      })
      .join('');
  }
  return '';
}

/** One frame of a signal demo as a standalone SVG document. */
export function frameSvg(state: SceneState, theme: Theme): string {
  const p = palettes[theme];
  const { pose, finger, palm, elbowFlick } = gesturePose(state);
  const surge = 3 * pose.speed;
  const ride = renderToStaticMarkup(
    <RideScene
      pose={pose}
      reveal={1}
      state="ete"
      theme={theme}
      shell={false}
      idPrefix="sig"
      rings={false}
    />
  ).replace(
    /^<svg[^>]*>/,
    `<svg x="${RIDER_PANEL.x}" y="${RIDER_PANEL.y}" width="${RIDER_PANEL.width}" height="${RIDER_PANEL.height}" viewBox="${RIDER_PANEL.viewBox}" preserveAspectRatio="xMidYMid meet">`
  );
  const overlay = `<svg x="${RIDER_PANEL.x}" y="${RIDER_PANEL.y}" width="${RIDER_PANEL.width}" height="${RIDER_PANEL.height}" viewBox="${RIDER_PANEL.viewBox}" preserveAspectRatio="xMidYMid meet"><g transform="translate(${f2(surge)} 0)">${handMarks(pose, finger, palm, theme)}${voiceArcs(pose, state.voice, state.u, PLAN_INKS[theme].signal)}${emphasis(state, pose, elbowFlick, theme)}</g></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160" width="${WIDTH}" height="${HEIGHT}" shape-rendering="geometricPrecision"><defs><clipPath id="plan-clip"><rect x="${PLAN.left}" y="0" width="${PLAN.right - PLAN.left}" height="160"/></clipPath></defs><rect width="320" height="160" fill="${p.ground}"/>${ride}${overlay}${planSvg(state, theme)}<path d="M${PLAN.left} 0V160" stroke="${p.ink3}" stroke-width="0.5"/></svg>`;
}

/** The loop's frames are u = f / frames, f = 0 … frames − 1 (frame `frames` would be frame 0). */
export function frameAt(id: SignalId, f: number): SceneState {
  return sceneState(id, f / PLANS[id].frames);
}

/** Exported for the timeline and the posters: wheel and travel periods are part of the loop. */
export const LOOP_CHECK = { GEAR, SIDE_TRAVEL };
