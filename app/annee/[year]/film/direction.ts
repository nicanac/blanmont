/**
 * What the film shows at any instant, as numbers: the camera, which shape the points are in, which
 * sheet is printed (night or day). Pure, so the page, the tests and the MP4 read the same film.
 *
 * Stage units: the stage is 2 high (−1 bottom, 1 top) and `2 × aspect` wide, centre 0/0.
 */
import {
  buildFilmTimeline,
  clamp01,
  easeInOut,
  easeOut,
  lerp,
  rideCourses,
  seasonReach,
  seg,
  track,
  type FilmRecordKey,
  type FilmScene,
  type FilmTimeline,
  type RideCourse,
  type YearFilmData,
} from '@/app/lib/year-film';

export type Vec3 = [number, number, number];

/** Vertical field of view. */
export const FOV_TAN = Math.tan((17 * Math.PI) / 180);

/** The beats of the opening, seconds. */
export const INTRO = { beat: 0.5, burst: 3.7, burstEnd: 6.1, dock: 9, docked: 10.8, map: 9.2 } as const;
/** The heart's beats, seconds into the arrival; the second one turns the sheet to day. */
export const BEATS = [3.1, 4.6, 6.1, 7.6] as const;
/** Seconds a wipe takes to cross the stage. */
export const WIPE_S = 1.25;
/** How far behind the biggest peloton the camera car drives, in km. */
const CAR_KM = 2.6;
/** Vertical exaggeration of the relief. */
const RELIEF = 7;

export interface Stage {
  /** Width / height. */
  aspect: number;
  /** Height in device pixels, and device pixels per CSS pixel. */
  px: number;
  dpr: number;
}

export interface Box {
  x: number;
  y: number;
  scale: number;
}

export interface StageLayout {
  narrow: boolean;
  /** The season's total: full stage, then docked at the top. `scale` = height of the figures. */
  figures: Box;
  dock: Box;
  bars: { left: number; top: number; perKm: number; row: number };
  squares: { left: number; base: number; step: number; rows: number; side: number; perRow: number; rowHeight: number };
  favourites: Array<{ x: number; y: number; r: number }>;
  heart: Box;
}

/** Where every shape sits on a stage of this aspect. `figuresAspect` = width / height of the total. */
export function layoutFor(aspect: number, data: YearFilmData, figuresAspect: number): StageLayout {
  const narrow = aspect < 1;
  const n = Math.max(1, data.rides.length);
  const longest = Math.max(1, ...data.rides.map((r) => r.distance));
  const crowd = Math.max(1, ...data.rides.map((r) => r.riders));
  const half = aspect * (narrow ? 0.9 : 0.88);

  const bigH = Math.min((aspect * (narrow ? 1.8 : 1.5)) / figuresAspect, 0.72);
  const dockH = Math.min((aspect * (narrow ? 1.5 : 0.8)) / figuresAspect, narrow ? 0.12 : 0.17);

  const barsTop = narrow ? 0.2 : 0.3;
  const row = Math.min(0.06, (barsTop + 0.92) / (n + 4));

  // As many rows as give the biggest squares.
  const room = narrow ? 0.98 : 1.12;
  const stepWith = (r: number): number => Math.min((half * 2) / Math.ceil(n / r), ((room / r) * (r > 1 ? 0.88 : 1)) / crowd, 0.06);
  const rows = [1, 2, 3, 4].reduce((best, r) => (stepWith(r) > stepWith(best) * 1.05 ? r : best), 1);
  const perRow = Math.ceil(n / rows);
  const rowHeight = room / rows;
  const step = stepWith(rows);

  const favs = data.favourites.length;
  const favourites = data.favourites.map((_, i) => {
    if (narrow) return { x: -aspect * 0.52, y: 0.46 - i * (1.32 / Math.max(4, favs)), r: Math.min(0.15, aspect * 0.33) };
    const gap = (half * 2) / Math.max(3, favs);
    return { x: (i - (favs - 1) / 2) * gap, y: -0.08, r: Math.min(gap * 0.56, 0.56) };
  });

  return {
    narrow,
    figures: { x: 0, y: 0.06, scale: bigH },
    dock: { x: 0, y: narrow ? 0.82 : 0.8, scale: dockH },
    bars: { left: -half, top: barsTop, perKm: (half * 2) / longest, row },
    squares: { left: (-perRow * step) / 2, base: -0.92, step, rows, side: step * 0.8, perRow, rowHeight },
    favourites,
    heart: { x: 0, y: narrow ? 0.2 : 0.2, scale: narrow ? Math.min(1, aspect * 1.5) : 1.05 },
  };
}

export interface FilmState {
  t: number;
  eye: Vec3;
  target: Vec3;
  relief: number;
  /** Beat of the first point, 0–1. */
  pulse: number;
  burst: number;
  dock: number;
  /** Pale print the figures leave behind once their points have gone, 0–1. */
  ghost: number;
  /** Ink of the map, 0–1, and how far it has developed (km). */
  map: number;
  developed: number;
  bars: number;
  squares: number;
  favourites: number;
  heart: number;
  /** Extra size of the heart, and the radius of the beat running through it. */
  beat: number;
  shock: number;
  /** Ride in focus (−1 none), how much the others fade, how high the climbs stand. */
  focus: number;
  fade: number;
  climbs: number;
  /** The biggest peloton on the road: opacity and head of the group along its course (0–1). */
  pack: number;
  packAt: number;
  /** Sheet before and after the wipe (0 night, 1 day), its progress, and whether it crosses the stage or the map. */
  sheets: [number, number];
  wipe: number;
  wipeOnStage: boolean;
  /** Sheet under the lettering. */
  day: boolean;
  /** Is this place of the map (km from Blanmont) on the day sheet? */
  dayAt(km: number): boolean;
  /** Turn of the favourites and of the heart, radians. */
  turn: number;
  heartTurn: number;
}

export interface Direction {
  timeline: FilmTimeline;
  courses: RideCourse[];
  /** `lift(x, z)` = height of the relief in km once exaggerated ×1. */
  at(t: number, aspect: number, lift?: (x: number, z: number) => number): FilmState;
}

type RecordScene = Extract<FilmScene, { kind: 'record' }>;

const mix3 = (a: Vec3, b: Vec3, p: number): Vec3 => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];

/** How far a wipe crossing the map has gone, km. */
export const wipeRadiusKm = (wipe: number): number => (wipe >= 1 ? 1e6 : 900 * Math.pow(wipe, 4.2));

/** A heartbeat: up fast, down slowly, 0 at both ends. */
export function heartbeat(s: number): number {
  if (s <= 0 || s >= 0.9) return 0;
  const first = s < 0.12 ? s / 0.12 : Math.max(0, 1 - (s - 0.12) / 0.3);
  const second = s < 0.3 ? 0 : s < 0.4 ? (s - 0.3) / 0.1 : Math.max(0, 1 - (s - 0.4) / 0.5);
  return Math.max(easeOut(first), 0.6 * easeOut(second));
}

/** `endOnDay`: the last beat turns the sheet to day paper, the page's own ground in the day theme. */
export function direct(data: YearFilmData, endOnDay = true): Direction {
  const timeline = buildFilmTimeline(data);
  const { scenes, seasonEnd, duration } = timeline;
  const courses = rideCourses(data);
  const reach = seasonReach(data, courses);

  const find = <K extends FilmScene['kind']>(kind: K): Extract<FilmScene, { kind: K }> | undefined =>
    scenes.find((s): s is Extract<FilmScene, { kind: K }> => s.kind === kind);
  const record = (key: FilmRecordKey): RecordScene | undefined =>
    scenes.find((s): s is RecordScene => s.kind === 'record' && s.record === key);
  const month = (m: number): number => scenes.find((s) => s.kind === 'month' && s.month === m)?.start ?? 0;

  const peloton = record('biggestPeloton');
  const toughest = record('toughest');
  const longest = record('longest');
  const carre = find('carre');
  const routes = find('routes');
  const arrivee = find('arrivee') as Extract<FilmScene, { kind: 'arrivee' }>;
  // The points leave the map for good at the first of these.
  const mapEnd = longest?.start ?? carre?.start ?? routes?.start ?? arrivee.start;

  // Light: the sheet turns to day in April and back to night in October.
  const wipes: Array<{ at: number; to: number; onStage: boolean }> = [
    { at: month(4), to: 1, onStage: false },
    { at: month(10), to: 0, onStage: false },
  ];
  if (endOnDay) wipes.push({ at: arrivee.start + BEATS[1] + 0.05, to: 1, onStage: true });

  // The middle of the season's courses: the camera drifts from Blanmont toward it.
  let cx = 0;
  let cz = 0;
  let weight = 0;
  courses.forEach((c, r) => {
    const w = data.rides[r].riders;
    for (let i = 0; i < c.points.length; i += 32) {
      const near = Math.hypot(c.points[i], c.points[i + 1]) < reach;
      if (!near) continue;
      cx += c.points[i] * w;
      cz += c.points[i + 1] * w;
      weight += w;
    }
  });
  cx = weight > 0 ? cx / weight : 0;
  cz = weight > 0 ? cz / weight : 0;

  const span = seasonEnd - INTRO.map;
  const after = Math.max(seasonEnd + 0.1, mapEnd);
  const azimuth = track([
    [INTRO.map, -0.5],
    [INTRO.map + span * 0.5, 2.1],
    [seasonEnd, 4.9],
    [after + 2, 5.7],
    [duration, 6.4],
  ]);
  const zoom = track([
    [INTRO.map, 0],
    [INTRO.map + 2.5, 0.12],
    [INTRO.map + span * 0.5, 0.82],
    [seasonEnd, 1],
    [after + 3, 0.94],
  ]);
  const tilt = track([
    [INTRO.map, 0.55],
    [INTRO.map + span * 0.25, 0.98],
    [INTRO.map + span * 0.7, 0.86],
    [seasonEnd, 0.92],
    [toughest ? toughest.start + 2 : seasonEnd + 0.5, toughest ? 1.24 : 0.92],
    [after + 3, toughest ? 1.2 : 0.92],
  ]);

  // The biggest peloton's road, smoothed for the camera car behind it.
  const packRide = peloton ? peloton.ride : -1;
  const packKm = packRide >= 0 ? Math.max(1, data.rides[packRide].distance) : 1;
  const road = packRide >= 0 ? courses[packRide].points : null;
  const roadAt = (kmAlong: number): [number, number] => {
    if (!road) return [0, 0];
    let x = 0;
    let z = 0;
    const n = 9;
    for (let k = 0; k < n; k++) {
      const f = clamp01((kmAlong + (k - (n - 1) / 2) * 0.22) / packKm) * (road.length / 2 - 1);
      const i = Math.min(Math.floor(f), road.length / 2 - 2);
      x += lerp(road[2 * i], road[2 * i + 2], f - i);
      z += lerp(road[2 * i + 1], road[2 * i + 3], f - i);
    }
    return [x / n, z / n];
  };

  // The toughest ride's own frame.
  const climbBox = { x: 0, z: 0, r: reach };
  if (toughest) {
    const { points } = courses[toughest.ride];
    const xs = points.filter((_, i) => i % 2 === 0);
    const zs = points.filter((_, i) => i % 2 === 1);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    climbBox.x = (x0 + x1) / 2;
    climbBox.z = (z0 + z1) / 2;
    climbBox.r = Math.max(6, Math.hypot(x1 - x0, z1 - z0) / 2);
  }

  const at = (tIn: number, aspect: number, lift: (x: number, z: number) => number = () => 0): FilmState => {
    const t = Math.min(Math.max(tIn, 0), duration);
    const inScene = (s: FilmScene | undefined, a: number, b: number): number => (s ? seg(t, s.start + a, s.start + b) : 0);

    // Points.
    const burst = seg(t, INTRO.burst, INTRO.burstEnd);
    const dock = easeInOut(seg(t, INTRO.dock, INTRO.docked));
    const pulse = Math.max(heartbeat(t - INTRO.beat), heartbeat(t - INTRO.beat - 1.5));
    const bars = inScene(longest, 0.1, 2.3);
    const squares = inScene(carre, 0, 2.6);
    const favs = inScene(routes, 0, 2.2);
    const heart = inScene(arrivee, 0, 2.7);

    // Focus.
    let focus = -1;
    let fade = 0;
    if (peloton && t < peloton.start + peloton.dur && t >= peloton.start) {
      focus = peloton.ride;
      fade = 0.8 * seg(t, peloton.start, peloton.start + 0.8) * (1 - seg(t, peloton.start + peloton.dur - 0.8, peloton.start + peloton.dur));
    } else if (toughest && t >= toughest.start && t < toughest.start + toughest.dur) {
      focus = toughest.ride;
      fade = 0.95 * seg(t, toughest.start + 0.8, toughest.start + 1.8) * (longest ? 1 : 1 - seg(t, toughest.start + toughest.dur - 0.6, toughest.start + toughest.dur));
    } else if (longest && t >= longest.start && t < longest.start + longest.dur) {
      focus = longest.ride;
      fade = 0.55 * seg(t, longest.start + 2, longest.start + 2.8) * (1 - seg(t, longest.start + longest.dur - 0.5, longest.start + longest.dur));
    }
    const climbs = toughest
      ? easeInOut(seg(t, toughest.start + 0.2, toughest.start + 2)) * (1 - easeInOut(seg(t, toughest.start + toughest.dur, toughest.start + toughest.dur + 1)))
      : 0;

    // Map.
    const developed = 70 * Math.pow(seg(t, INTRO.map, INTRO.map + 4.2), 2.2);
    const map = seg(t, INTRO.map, INTRO.map + 0.4) * (1 - easeInOut(seg(t, mapEnd, mapEnd + 1)));

    // Light.
    let sheets: [number, number] = [0, 0];
    let wipe = 1;
    let wipeOnStage = false;
    let day = false;
    for (const w of wipes) {
      if (t < w.at) break;
      sheets = [sheets[1], w.to];
      wipe = seg(t, w.at, w.at + WIPE_S);
      wipeOnStage = w.onStage;
      day = wipe > (w.onStage ? 0.52 : 0.38) ? w.to === 1 : sheets[0] === 1;
    }

    // Camera: one slow turn round Blanmont over the year, pulling out as the season grows.
    const fit = (km: number): number => km / (FOV_TAN * Math.min(1, aspect * 0.95));
    const dist = Math.exp(lerp(Math.log(fit(6)), Math.log(fit(reach * 0.92)), zoom(t)));
    const polar = tilt(t);
    const az = azimuth(t);
    const p = zoom(t);
    const focusX = cx * p;
    const focusZ = cz * p;
    // The toughest ride is framed whole, its storeys against the sky.
    const near = toughest ? easeInOut(seg(t, toughest.start - 0.2, toughest.start + 2)) : 0;
    const tx = lerp(focusX, climbBox.x, near);
    const tz = lerp(focusZ, climbBox.z, near);
    const td = Math.exp(lerp(Math.log(dist), Math.log(fit(climbBox.r * 0.86)), near));
    let target: Vec3 = [tx, 0.3 + near * td * 0.02, tz];
    let eye: Vec3 = [tx + td * Math.sin(polar) * Math.sin(az), td * Math.cos(polar), tz + td * Math.sin(polar) * Math.cos(az)];
    // On a phone the map sits a little high, clear of the lettering under it.
    const raise = (aspect < 1 ? 0.2 : 0.02) * td * FOV_TAN;
    const up: Vec3 = [-Math.cos(polar) * Math.sin(az), Math.sin(polar), -Math.cos(polar) * Math.cos(az)];
    eye = [eye[0] - up[0] * raise, eye[1] - up[1] * raise, eye[2] - up[2] * raise];
    target = [target[0] - up[0] * raise, target[1] - up[1] * raise, target[2] - up[2] * raise];
    let relief = RELIEF;

    // The camera car behind the biggest peloton.
    let pack = 0;
    let packAt = 0;
    if (peloton) {
      const local = t - peloton.start;
      // Down to the road and back up at an even zoom: equal times halve or double the distance.
      const sine = (x: number): number => (1 - Math.cos(Math.PI * x)) / 2;
      const down = sine(seg(local, 0, 1.8)) * (1 - sine(seg(local, peloton.dur - 1.6, peloton.dur)));
      const w = 1 - (Math.exp(lerp(Math.log(td), Math.log(CAR_KM), down)) - CAR_KM) / (td - CAR_KM);
      if (local >= 0 && local <= peloton.dur) {
        const head = 0.6 + local * 0.92;
        packAt = clamp01(head / packKm);
        pack = seg(local, 0.7, 1.4) * (1 - seg(local, peloton.dur - 0.9, peloton.dur - 0.3));
        relief = lerp(RELIEF, 4, w);
        const swing = lerp(1.5, -0.7, seg(local, 0.6, peloton.dur - 0.6));
        const back = roadAt(head - 2.5);
        const front = roadAt(head - 0.1);
        const dx = front[0] - back[0];
        const dz = front[1] - back[1];
        const l = Math.hypot(dx, dz) || 1;
        const ex = back[0] - (dz / l) * swing;
        const ez = back[1] + (dx / l) * swing;
        const ground = Math.max(lift(ex, ez), lift(back[0], back[1]), lift(front[0], front[1])) * relief;
        eye = mix3(eye, [ex, ground + 0.95, ez], w);
        // Aim a little short of the head, at the middle of the peloton.
        const aim: Vec3 = [lerp(back[0], front[0], 0.8), 0, lerp(back[1], front[1], 0.8)];
        aim[1] = lift(aim[0], aim[2]) * relief;
        target = mix3(target, aim, easeInOut(clamp01(w * 1.15)));
      }
    }

    // The heart.
    const local = t - arrivee.start;
    let beat = 0;
    let shock = -1;
    for (const b of BEATS) {
      beat = Math.max(beat, heartbeat(local - b));
      if (local >= b && local < b + 0.8) shock = ((local - b) / 0.8) * 1.3;
    }

    return {
      t,
      eye,
      target,
      relief,
      pulse,
      burst,
      dock,
      ghost: seg(t, INTRO.docked, INTRO.docked + 0.4) * (1 - seg(t, seasonEnd - 0.5, seasonEnd + 0.3)),
      map,
      developed,
      bars,
      squares,
      favourites: favs,
      heart,
      beat,
      shock,
      focus,
      fade,
      climbs,
      pack,
      packAt,
      sheets,
      wipe,
      wipeOnStage,
      day,
      dayAt: (km) => (wipeOnStage ? day : sheets[wipeRadiusKm(wipe) > km ? 1 : 0] === 1),
      turn: routes ? (t - routes.start) * 0.22 - 0.6 : 0,
      heartTurn: 0.5 * (1 - easeOut(seg(local, 1.2, 4.4))) + 0.1 * Math.sin(local * 0.7) * seg(local, 1.2, 4.4),
    };
  };

  return { timeline, courses, at };
}

// ---------------------------------------------------------------------------------------------
// Matrices (column-major, as WebGL reads them)

export type Mat4 = Float32Array;

export function perspective(aspect: number, near: number, far: number): Mat4 {
  const f = 1 / FOV_TAN;
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export interface Lens {
  view: Mat4;
  proj: Mat4;
  /** Inverse of proj × view. */
  inverse: Mat4;
  /** Place of a map point in stage units, with its depth in km (negative = behind the camera). */
  project(p: Vec3): { x: number; y: number; depth: number };
}

export function lensOf(eye: Vec3, target: Vec3, aspect: number): Lens {
  const z = unit(sub(eye, target));
  const x = unit(cross([0, 1, 0], z));
  const y = cross(z, x);
  const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  const near = 0.05;
  const far = 1500;
  const proj = perspective(aspect, near, far);
  // Inverse of the rigid view times the inverse of the projection, written out.
  const invProj = [1 / proj[0], 0, 0, 0, 0, 1 / proj[5], 0, 0, 0, 0, 0, 1 / proj[14], 0, 0, -1, proj[10] / proj[14]];
  const invView = [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, eye[0], eye[1], eye[2], 1];
  const inverse = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += invView[4 * k + r] * invProj[4 * c + k];
      inverse[4 * c + r] = v;
    }
  }
  return {
    view,
    proj,
    inverse,
    project(p) {
      const d = sub(p, eye);
      const depth = -dot(z, d);
      const s = 1 / (FOV_TAN * Math.max(0.001, Math.abs(depth)));
      return { x: dot(x, d) * s, y: dot(y, d) * s, depth };
    },
  };
}
