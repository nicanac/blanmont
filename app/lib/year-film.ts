/**
 * « Le film de l'année »: the season told as one film on the Blanmont survey sheet.
 *
 * A red loop leaves Blanmont on 1 January and comes home on 31 December; each month is a stop
 * where a sheet opens with its rides, then the records, the Carré Vert and the favourite courses
 * close the season. Everything here is pure: the data the film needs (`toFilmData`), its timeline
 * in seconds (`buildFilmTimeline`) and the camera at any instant (`cameraKeys`, `cameraAt`).
 *
 * One timeline, two outputs: the page scrubs it with the scroll, and HyperFrames seeks the same
 * timeline frame by frame to render the MP4 (`video/annee`).
 */
import type { YearReview } from './year-review';

export type FilmRecordKey = 'biggestPeloton' | 'longest' | 'toughest';

export interface FilmRide {
  isoDate: string;
  dayLabel: string;
  /** 1–12. */
  month: number;
  /** Course name, or the meeting point when the ride has no course. */
  name: string;
  distance: number;
  elevation: number;
  riders: number;
}

export interface FilmMonth {
  /** 1–12. */
  index: number;
  name: string;
  rides: number;
  attendance: number;
  pelotonKm: number;
}

/** Only what the film shows: no course geometry, no member ids. */
export interface YearFilmData {
  year: number;
  totals: {
    rides: number;
    attendances: number;
    pelotonKm: number;
    pelotonElevation: number;
    avgPeloton: number;
    activeMembers: number;
    totalMembers: number;
    courses: number;
  };
  months: FilmMonth[];
  peakMonth: number | null;
  rides: FilmRide[];
  records: Array<{ key: FilmRecordKey; ride: number }>;
  podium: Array<{ rank: number; name: string; rides: number; percent: number }>;
  possibleCarres: number;
  tiers: { or: number; argent: number; bronze: number; peloton: number };
  favourites: Array<{ name: string; rides: number; distance: number }>;
  topRated: Array<{ name: string; rating: number; reviews: number }>;
}

export const RECORD_KEYS: FilmRecordKey[] = ['biggestPeloton', 'longest', 'toughest'];

export function toFilmData(review: YearReview): YearFilmData {
  const { totals } = review;
  return {
    year: review.year,
    totals: {
      rides: totals.rides,
      attendances: totals.attendances,
      pelotonKm: totals.pelotonKm,
      pelotonElevation: totals.pelotonElevation,
      avgPeloton: totals.avgPeloton,
      activeMembers: totals.activeMembers,
      totalMembers: totals.totalMembers,
      courses: totals.courses,
    },
    months: review.months.map((m) => ({
      index: m.index,
      name: m.name,
      rides: m.rides,
      attendance: m.attendance,
      pelotonKm: m.pelotonKm,
    })),
    peakMonth: review.peakMonth,
    rides: review.rides.map((r) => ({
      isoDate: r.isoDate,
      dayLabel: r.dayLabel,
      month: r.month,
      name: (r.routeId && review.routes[r.routeId]?.name) || r.location,
      distance: r.distance,
      elevation: r.elevation,
      riders: r.riders,
    })),
    records: RECORD_KEYS.flatMap((key) => {
      const record = review.records[key];
      return record ? [{ key, ride: record.ride }] : [];
    }),
    podium: review.podium.slice(0, 3).map((p) => ({ rank: p.rank, name: p.name, rides: p.rides, percent: p.percent })),
    possibleCarres: review.possibleCarres,
    tiers: { or: review.tiers.or, argent: review.tiers.argent, bronze: review.tiers.bronze, peloton: review.tiers.peloton },
    favourites: review.favouriteRoutes.flatMap((id) => {
      const route = review.routes[id];
      return route ? [{ name: route.name, rides: route.rides, distance: route.distance }] : [];
    }),
    topRated: review.topRated.map((r) => ({ name: r.name, rating: r.rating, reviews: r.reviews })),
  };
}

// ---------------------------------------------------------------------------------------------
// Timeline

export type FilmScene =
  | { kind: 'depart'; id: string; start: number; dur: number }
  | { kind: 'month'; id: string; start: number; dur: number; month: number; open: boolean }
  | { kind: 'record'; id: string; start: number; dur: number; record: FilmRecordKey; ride: number; first: boolean }
  | { kind: 'carre'; id: string; start: number; dur: number }
  | { kind: 'routes'; id: string; start: number; dur: number }
  | { kind: 'arrivee'; id: string; start: number; dur: number };

/** A scene before its start is known. */
type SceneDraft = FilmScene extends infer S ? (S extends FilmScene ? Omit<S, 'start'> : never) : never;

export interface FilmTimeline {
  scenes: FilmScene[];
  duration: number;
  /** Start of the first scene after December: the loop's home stretch is ridden there. */
  homeAt: number;
}

/** Seconds per scene. A month with no ride only passes its stop. */
export const DUR = {
  depart: 8,
  month: 7.5,
  quietMonth: 2.6,
  /** The first record also rides home and lifts off over the whole loop. */
  firstRecord: 5.6,
  record: 4.2,
  carre: 8,
  routes: 7,
  arrivee: 8,
} as const;

export function buildFilmTimeline(data: YearFilmData): FilmTimeline {
  const scenes: FilmScene[] = [];
  let t = 0;
  const push = (scene: SceneDraft): void => {
    scenes.push({ ...scene, start: round(t) } as FilmScene);
    t += scene.dur;
  };
  push({ kind: 'depart', id: 'depart', dur: DUR.depart });
  for (let month = 1; month <= 12; month++) {
    const open = (data.months[month - 1]?.rides ?? 0) > 0;
    push({ kind: 'month', id: `m${month}`, dur: open ? DUR.month : DUR.quietMonth, month, open });
  }
  const homeAt = round(t);
  data.records.forEach((r, i) =>
    push({ kind: 'record', id: `record-${r.key}`, dur: i === 0 ? DUR.firstRecord : DUR.record, record: r.key, ride: r.ride, first: i === 0 })
  );
  if (data.podium.length > 0) push({ kind: 'carre', id: 'carre', dur: DUR.carre });
  if (data.favourites.length > 0) push({ kind: 'routes', id: 'routes', dur: DUR.routes });
  push({ kind: 'arrivee', id: 'arrivee', dur: DUR.arrivee });
  return { scenes, duration: round(t), homeAt };
}

/** The scene playing at `t` (the last one past the end) and the time inside it. */
export function sceneAt(timeline: FilmTimeline, t: number): { scene: FilmScene; index: number; local: number } {
  const { scenes } = timeline;
  let index = 0;
  for (let i = 0; i < scenes.length; i++) if (t >= scenes[i].start) index = i;
  return { scene: scenes[index], index, local: t - scenes[index].start };
}

/** The chapters the page offers as jump links, in film order. */
export function filmChapters(timeline: FilmTimeline, data: YearFilmData): Array<{ id: string; label: string; short: string; start: number }> {
  const out: Array<{ id: string; label: string; short: string; start: number }> = [];
  for (const s of timeline.scenes) {
    if (s.kind === 'depart') out.push({ id: s.id, label: 'Départ', short: 'Départ', start: s.start });
    else if (s.kind === 'month') {
      const name = data.months[s.month - 1]?.name ?? '';
      out.push({ id: s.id, label: name, short: name.slice(0, 1).toUpperCase(), start: s.start });
    } else if (s.kind === 'record' && s.first) out.push({ id: 'records', label: 'Les records', short: 'Records', start: s.start });
    else if (s.kind === 'carre') out.push({ id: s.id, label: 'Le Carré Vert', short: 'Carré Vert', start: s.start });
    else if (s.kind === 'routes') out.push({ id: s.id, label: 'Les parcours', short: 'Parcours', start: s.start });
    else if (s.kind === 'arrivee') out.push({ id: s.id, label: 'Arrivée', short: 'Arrivée', start: s.start });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Easing

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 before `a`, 1 after `b`, linear between. */
export const seg = (t: number, a: number, b: number): number => (b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)));
export const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;
export const easeOut = (p: number): number => 1 - Math.pow(1 - p, 3);
export const easeIn = (p: number): number => p * p * p;
export const easeInOut = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
/** Overshoots then settles: a marker stamped on the sheet. */
export const easeOutBack = (p: number, s = 1.7): number => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);

const round = (v: number): number => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------------------------------------
// Camera

/** When the camera has reached a record's ride (absolute seconds): its chip comes in then. */
export function recordFocusAt(scene: { start: number; dur: number; first: boolean }): number {
  return round(scene.start + scene.dur - (scene.first ? 1.4 : 2.6));
}

/**
 * Where the camera looks on the sheet. `z: 'full'` frames the whole sheet; `side` 1 = a sheet is
 * open beside the map, -0.5 = a card covers the start of the stage and the map makes room.
 */
export interface CameraKey {
  t: number;
  /** Seconds the move takes, ending at `t`. */
  d: number;
  x: number;
  y: number;
  z: number | 'full';
  side: number;
}

export interface Camera {
  x: number;
  y: number;
  z: number;
  side: number;
}

/**
 * Camera keys for the whole film, in sheet units. `stop(i)` is the sheet point of loop knot i
 * (0 = Blanmont, 1–12 = the months, 13 = Blanmont again); `ridePoint(i)` the point of ride i.
 */
export function cameraKeys(
  timeline: FilmTimeline,
  stop: (knot: number) => [number, number],
  ridePoint: (ride: number) => [number, number],
  centre: [number, number]
): CameraKey[] {
  const keys: CameraKey[] = [];
  const key = (t: number, d: number, p: [number, number], z: number | 'full', side = 0): void => {
    keys.push({ t: round(t), d, x: p[0], y: p[1], z, side });
  };
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const s of timeline.scenes) {
    const end = s.start + s.dur;
    if (s.kind === 'depart') {
      key(0, 0, centre, 'full', -0.5);
      key(s.dur - 2.6, 0, centre, 'full', -0.5);
      key(s.dur, 2.4, mid(stop(0), stop(1)), 0.42);
    } else if (s.kind === 'month') {
      const here = stop(s.month);
      key(s.start + 1.4, 1.4, here, 0.5);
      if (s.open) {
        key(s.start + 2.4, 1, here, 0.68, 1);
        key(end - 0.9, 0, here, 0.7, 1);
        key(end, 0.9, mid(here, stop(s.month + 1)), 0.45);
      }
    } else if (s.kind === 'record') {
      if (s.first) {
        key(s.start + 1.2, 1.2, stop(13), 0.45);
        key(s.start + 2.4, 1.2, centre, 'full');
      }
      key(recordFocusAt(s), 1.2, ridePoint(s.ride), 0.62);
    } else if (s.kind === 'carre' || s.kind === 'routes') {
      key(s.start + 1, 1, centre, 'full', 1);
    } else if (s.kind === 'arrivee') {
      key(s.start + 1.4, 1.4, centre, 'full', -0.5);
    }
  }
  return keys.sort((a, b) => a.t - b.t);
}

/** The camera at `t`: each key is reached by an eased move of `d` seconds; zoom moves in log space. */
export function cameraAt(keys: CameraKey[], t: number, fullZ: number): Camera {
  const zOf = (k: CameraKey): number => (k.z === 'full' ? fullZ : k.z);
  let cam: Camera = { x: keys[0].x, y: keys[0].y, z: zOf(keys[0]), side: keys[0].side };
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t <= b.t - b.d) break;
    const p = b.d > 0 ? easeInOut(seg(t, b.t - b.d, b.t)) : 1;
    cam = {
      x: lerp(cam.x, b.x, p),
      y: lerp(cam.y, b.y, p),
      z: Math.exp(lerp(Math.log(cam.z), Math.log(zOf(b)), p)),
      side: lerp(cam.side, b.side, p),
    };
    if (p < 1) break;
  }
  return cam;
}

// ---------------------------------------------------------------------------------------------
// Stage layout

/** Logical stage height; the width follows the screen between a phone column and 16:9. */
export const STAGE_H = 1080;
export const STAGE_MIN_W = 720;
export const STAGE_MAX_W = 1920;

export interface StageLayout {
  w: number;
  h: number;
  /** Narrow stage: the sheet opens below the map instead of beside it. */
  narrow: boolean;
  /** Where an open sheet sits, in stage px. */
  panel: { x: number; y: number; w: number; h: number };
  /** Screen point the camera target lands on, without and with an open sheet. */
  centre: { x: number; y: number };
  side: { x: number; y: number };
}

/** The stage for a box of `boxW × boxH` CSS px: its logical size and the scale that fits it. */
export function stageFor(boxW: number, boxH: number): { w: number; scale: number } {
  const aspect = boxH > 0 ? boxW / boxH : 16 / 9;
  const w = Math.round(Math.min(STAGE_MAX_W, Math.max(STAGE_MIN_W, STAGE_H * aspect)));
  const scale = Math.min(boxW / w, boxH / STAGE_H);
  return { w, scale: Number.isFinite(scale) && scale > 0 ? scale : 1 };
}

export function stageLayout(w: number): StageLayout {
  const h = STAGE_H;
  const narrow = w < 1400;
  if (narrow) {
    const panel = { x: 40, y: 400, w: w - 80, h: h - 440 };
    return { w, h, narrow, panel, centre: { x: w / 2, y: h / 2 }, side: { x: w / 2, y: 220 } };
  }
  const pw = Math.min(900, Math.round(w * 0.47));
  const panel = { x: w - 72 - pw, y: 84, w: pw, h: h - 168 };
  return { w, h, narrow, panel, centre: { x: w / 2, y: h / 2 }, side: { x: (w - pw - 72) / 2, y: h / 2 - 40 } };
}
