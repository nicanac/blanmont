/**
 * Kinematics of the outfit guide's ride-off: once dressed, the rider (side view, same 150×225
 * sheet and ground line as the dressing video) pushes off, pedals four turns, freewheels and
 * puts a foot down again. Pure functions of the elapsed time, so the scene is deterministic and
 * every frame can be tested.
 *
 * Units are the video's viewBox units (ground at y 199). The bike faces right; "near" is the side
 * facing the viewer (drawn over the frame), "far" the other (drawn behind it).
 */

export type Pt = { x: number; y: number };

/* ── Timeline (ms) ──────────────────────────────────────────────────────────────────────────── */

/** Plotter wipe from the dressed front view to the side view. */
export const WIPE_IN_MS = 450;
/** Wipe back to the front view when the outfit changes. */
export const WIPE_OUT_MS = 350;
const PEDAL_START = 650;
const PEDAL_MS = 3600;
const PEDAL_END = PEDAL_START + PEDAL_MS;
const MOUNT_MS = 450;
const DISMOUNT_START = PEDAL_END - 100;
/** The ride is over (rider stopped, near foot down): the last frame stays on screen. */
export const RIDE_END_MS = DISMOUNT_START + MOUNT_MS;

const TURNS = 4;
/** Wheel turns per crank turn (a 50×19 gear). */
export const GEAR = 2.6;

/* ── Bike geometry ──────────────────────────────────────────────────────────────────────────── */

export const GROUND_Y = 199;
export const WHEEL_R = 28;
export const RIM_R = 25.4;
export const REAR_AXLE: Pt = { x: 34, y: GROUND_Y - WHEEL_R };
export const FRONT_AXLE: Pt = { x: 117, y: GROUND_Y - WHEEL_R };
export const BB: Pt = { x: 71, y: 176 };
export const CRANK = 13.5;
export const SEAT_TOP: Pt = { x: 56, y: 124 };
export const SADDLE: Pt = { x: 53.4, y: 115.6 };
export const HEAD_TOP: Pt = { x: 106, y: 121 };
export const HEAD_BOTTOM: Pt = { x: 109.5, y: 133 };
/** Hands on the brake hoods. */
export const HOODS: Pt = { x: 114, y: 118.5 };

/* ── Rider ──────────────────────────────────────────────────────────────────────────────────── */

export const THIGH = 38;
export const SHIN = 38.5;
export const UPPER_ARM = 25;
export const FOREARM = 24;
export const TORSO = 46;
export const HEAD_R = 8;

/** Far pedal at 2 o'clock: the foot ready to push. */
export const CRANK_START = -Math.PI / 6;
/** Riding: on the saddle, back at 42°. */
const RIDE_HIP: Pt = { x: 52.5, y: 111.5 };
const RIDE_BACK = (-42 * Math.PI) / 180;
/** Stopped: slid forward off the saddle, back more upright, near foot on the road. */
const REST_HIP: Pt = { x: 60, y: 118 };
const REST_BACK = (-58 * Math.PI) / 180;
const REST_FOOT: Pt = { x: 58, y: 194 };

export interface RidePose {
  /** 0 = front view only, 1 = side view covers the figure (plotter wipe from the right). */
  reveal: number;
  /** Far crank angle (rad, screen coordinates: increasing = pedalling forward). */
  crank: number;
  /** Wheel rotation (rad). */
  wheel: number;
  /** Distance ridden (units): drives the road dashes and the ring drift. */
  travel: number;
  /** 0 standing still … 1 full cadence. */
  speed: number;
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  /** Unit vector hip → shoulder. */
  back: Pt;
  near: Limb;
  far: Limb;
  nearArm: Limb;
  farArm: Limb;
  nearPedal: Pt;
  farPedal: Pt;
}

export interface Limb {
  root: Pt;
  joint: Pt;
  end: Pt;
}

/* ── Maths ──────────────────────────────────────────────────────────────────────────────────── */

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
export const easeInOut = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};
export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Two-bone inverse kinematics: the joint between `root` and `end` for bones `l1`, `l2`.
 * `bend` −1 puts the joint on the right of root → end (a knee pointing forward), +1 on its left
 * (an elbow dropping down and back). Out of reach, the limb straightens toward the end.
 */
export function solveJoint(root: Pt, end: Pt, l1: number, l2: number, bend: 1 | -1): Pt {
  const dx = end.x - root.x;
  const dy = end.y - root.y;
  const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1e-6, l1 + l2 - 1e-6);
  const base = Math.atan2(dy, dx);
  const alpha = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const a = base + bend * alpha;
  return { x: root.x + l1 * Math.cos(a), y: root.y + l1 * Math.sin(a) };
}

/**
 * Normalised crank travel 0..1 over the pedalling window: a trapezoid of cadence (spin up over
 * the first quarter, cruise, ease down over the last 30 %), so the turn count is exact and the
 * crank stops where it started.
 */
export function pedalProgress(u: number): { s: number; v: number } {
  const a = 0.25;
  const d = 0.3;
  const c = clamp(u, 0, 1);
  const peak = 1 / (1 - a / 2 - d / 2); // area under the cadence curve = 1
  if (c < a) return { s: (peak * c * c) / (2 * a), v: c / a };
  if (c <= 1 - d) return { s: (peak * a) / 2 + peak * (c - a), v: 1 };
  const r = 1 - c; // time left
  return { s: 1 - (peak * r * r) / (2 * d), v: r / d };
}

const pedalAt = (angle: number): Pt => ({ x: BB.x + CRANK * Math.cos(angle), y: BB.y + CRANK * Math.sin(angle) });
/** The ankle sits behind and above the pedal spindle (ball of the foot on the pedal). */
const ankleOn = (pedal: Pt): Pt => ({ x: pedal.x - 4, y: pedal.y - 3.5 });

/**
 * A rider cruising on the saddle, crank at `crank`, both hands on the hoods: the riding pose of
 * `ridePose` without its start and stop, for scenes that loop (the safety charter's signal demos).
 * `speed` 0…1 scales the bounce and the speed marks; `travel` drives the road dashes.
 */
export function cruisePose(crank: number, speed = 1, travel = 0): RidePose {
  const bob = 0.5 * Math.sin(2 * crank) * speed;
  const hip = { x: RIDE_HIP.x, y: RIDE_HIP.y + bob };
  const back = { x: Math.cos(RIDE_BACK), y: Math.sin(RIDE_BACK) };
  const shoulder = { x: hip.x + TORSO * back.x, y: hip.y + TORSO * back.y };
  const head = { x: shoulder.x + 9.5, y: shoulder.y - 8 };
  const farPedal = pedalAt(crank);
  const nearPedal = pedalAt(crank + Math.PI);
  const nearAnkle = ankleOn(nearPedal);
  const farAnkle = ankleOn(farPedal);
  const farShoulder = { x: shoulder.x - 1.5, y: shoulder.y - 1 };
  const farHands = { x: HOODS.x - 1, y: HOODS.y - 1 };
  return {
    reveal: 1,
    crank,
    wheel: GEAR * (crank - CRANK_START),
    travel,
    speed,
    hip,
    shoulder,
    head,
    back,
    near: { root: hip, joint: solveJoint(hip, nearAnkle, THIGH, SHIN, -1), end: nearAnkle },
    far: { root: hip, joint: solveJoint(hip, farAnkle, THIGH, SHIN, -1), end: farAnkle },
    nearArm: { root: shoulder, joint: solveJoint(shoulder, HOODS, UPPER_ARM, FOREARM, 1), end: HOODS },
    farArm: { root: farShoulder, joint: solveJoint(farShoulder, farHands, UPPER_ARM, FOREARM, 1), end: farHands },
    nearPedal,
    farPedal,
  };
}

/** Pose of the ride at `ms` since the wipe started. */
export function ridePose(ms: number): RidePose {
  const t = clamp(ms, 0, RIDE_END_MS);
  const reveal = easeInOut(t / WIPE_IN_MS);
  const { s, v } = pedalProgress((t - PEDAL_START) / PEDAL_MS);
  const turned = TURNS * 2 * Math.PI * s;
  const crank = CRANK_START + turned;
  const wheel = GEAR * turned;
  const travel = wheel * RIM_R;

  // 0 = stopped pose, 1 = riding pose: mount at the start, dismount at the end.
  const mount = smooth((t - PEDAL_START) / MOUNT_MS);
  const dismount = smooth((t - DISMOUNT_START) / MOUNT_MS);
  const riding = mount * (1 - dismount);

  const bob = 0.5 * Math.sin(2 * crank) * v; // a light bounce on each stroke
  const hip = { ...lerpPt(REST_HIP, RIDE_HIP, riding), y: lerp(REST_HIP.y, RIDE_HIP.y, riding) + bob };
  const backAngle = lerp(REST_BACK, RIDE_BACK, riding);
  const back = { x: Math.cos(backAngle), y: Math.sin(backAngle) };
  const shoulder = { x: hip.x + TORSO * back.x, y: hip.y + TORSO * back.y };
  const head = { x: shoulder.x + 7.5 + 2 * riding, y: shoulder.y - 9.5 + 1.5 * riding };

  const farPedal = pedalAt(crank);
  const nearPedal = pedalAt(crank + Math.PI);
  // Near foot: on the road when stopped, lifted onto its pedal (a small arc) when riding.
  const lift = Math.sin(Math.PI * riding) * 6;
  const onPedal = ankleOn(nearPedal);
  const nearAnkle = { x: lerp(REST_FOOT.x, onPedal.x, riding), y: lerp(REST_FOOT.y, onPedal.y, riding) - lift };
  const farAnkle = ankleOn(farPedal);

  const near: Limb = { root: hip, joint: solveJoint(hip, nearAnkle, THIGH, SHIN, -1), end: nearAnkle };
  const far: Limb = { root: hip, joint: solveJoint(hip, farAnkle, THIGH, SHIN, -1), end: farAnkle };
  // Far shoulder a touch further back and up: the arm behind the torso.
  const farShoulder = { x: shoulder.x - 1.5, y: shoulder.y - 1 };
  const farHands = { x: HOODS.x - 1, y: HOODS.y - 1 };
  const nearArm: Limb = { root: shoulder, joint: solveJoint(shoulder, HOODS, UPPER_ARM, FOREARM, 1), end: HOODS };
  const farArm: Limb = { root: farShoulder, joint: solveJoint(farShoulder, farHands, UPPER_ARM, FOREARM, 1), end: farHands };

  return { reveal, crank, wheel, travel, speed: v, hip, shoulder, head, back, near, far, nearArm, farArm, nearPedal, farPedal };
}
