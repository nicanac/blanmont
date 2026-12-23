/**
 * « Le film de l'année »: the season told with one idea, *one red point per kilometre ridden by
 * one of us*.
 *
 * The points first print the season's total in figures. Month after month they leave the figures,
 * gather in Blanmont and run onto the course of each ride, over the real relief of the territory;
 * then the same points stand up as the records, tidy up as the Carré Vert, draw the favourite
 * courses, and end as the club's Heart Line mark.
 *
 * Everything here is pure: the data the film needs (`toFilmData`), its timeline in seconds
 * (`buildFilmTimeline`), the courses in kilometres (`rideCourses`) and the share-out of the points
 * (`buildGrains`). The drawing lives in `app/annee/[year]/film/`; a frame depends on `t` alone, so
 * the page plays the same film that `scripts/year-film-video.ts` renders to MP4.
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
  /** Index in `YearFilmData.courses`, null when the course of the ride is unknown. */
  course: number | null;
}

export interface FilmMonth {
  /** 1–12. */
  index: number;
  name: string;
  rides: number;
  attendance: number;
  pelotonKm: number;
}

/** Only what the film shows: the courses the page already prints, no member ids. */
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
  /** Flat [x0, y0, x1, y1, …] per course, in % of the 32 km sheet (Blanmont = 50/50). */
  courses: number[][];
  records: Array<{ key: FilmRecordKey; ride: number }>;
  podium: Array<{ rank: number; name: string; rides: number; percent: number }>;
  possibleCarres: number;
  tiers: { or: number; argent: number; bronze: number; peloton: number };
  /** `course` indexes `courses`. */
  favourites: Array<{ name: string; rides: number; distance: number; course: number }>;
}

/**
 * Records in film order: the biggest peloton is watched leaving Blanmont, the climbs then rise
 * from the map, and the courses are last pulled straight to compare their length.
 */
export const RECORD_KEYS: FilmRecordKey[] = ['biggestPeloton', 'toughest', 'longest'];

export function toFilmData(review: YearReview): YearFilmData {
  const { totals } = review;
  const ids = Object.keys(review.routes);
  const courseOf = new Map(ids.map((id, i) => [id, i]));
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
      course: r.routeId ? (courseOf.get(r.routeId) ?? null) : null,
    })),
    courses: ids.map((id) => review.routes[id].path),
    records: RECORD_KEYS.flatMap((key) => {
      const record = review.records[key];
      return record ? [{ key, ride: record.ride }] : [];
    }),
    podium: review.podium.slice(0, 3).map((p) => ({ rank: p.rank, name: p.name, rides: p.rides, percent: p.percent })),
    possibleCarres: review.possibleCarres,
    tiers: { or: review.tiers.or, argent: review.tiers.argent, bronze: review.tiers.bronze, peloton: review.tiers.peloton },
    favourites: review.favouriteRoutes.flatMap((id) => {
      const route = review.routes[id];
      return route ? [{ name: route.name, rides: route.rides, distance: route.distance, course: courseOf.get(id) ?? 0 }] : [];
    }),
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
  /** When each ride leaves the figures for its course, seconds. */
  rideStarts: number[];
  /** End of December: every point is on the map. */
  seasonEnd: number;
}

/** Seconds per scene. */
export const DUR = {
  depart: 11.5,
  /** A month with no ride only turns its page. */
  quietMonth: 0.9,
  monthMin: 2.4,
  monthMax: 3.8,
  biggestPeloton: 6.5,
  toughest: 5.5,
  longest: 6,
  carre: 8.5,
  routes: 7.5,
  arrivee: 10,
} as const;

/** Seconds a ride takes from the figures to the last point on its course. */
export const RIDE_FALL = 0.7;
export const RIDE_RUN = 1.7;

/** A month lasts a little longer when the club rode more. */
export function monthDuration(rides: number): number {
  if (rides <= 0) return DUR.quietMonth;
  return round(Math.min(DUR.monthMax, DUR.monthMin + 0.16 * (rides - 1)));
}

export function buildFilmTimeline(data: YearFilmData): FilmTimeline {
  const scenes: FilmScene[] = [];
  const rideStarts = data.rides.map(() => 0);
  let t = 0;
  const push = (scene: SceneDraft): void => {
    scenes.push({ ...scene, start: round(t) } as FilmScene);
    t = round(t + scene.dur);
  };
  push({ kind: 'depart', id: 'depart', dur: DUR.depart });
  for (let month = 1; month <= 12; month++) {
    const indexes = data.rides.flatMap((r, i) => (r.month === month ? [i] : []));
    const start = t;
    const dur = monthDuration(indexes.length);
    push({ kind: 'month', id: `m${month}`, dur, month, open: indexes.length > 0 });
    // The month's rides leave one after the other, the last one early enough to be seen running.
    indexes.forEach((i, k) => {
      rideStarts[i] = round(start + 0.1 + (k / Math.max(1, indexes.length)) * (dur - 1.1));
    });
  }
  // The last ride finishes on the map before the records.
  const landed = rideStarts.length > 0 ? Math.max(...rideStarts) + RIDE_FALL + RIDE_RUN + 0.4 : 0;
  const last = scenes[scenes.length - 1];
  if (landed > t) {
    last.dur = round(last.dur + landed - t);
    t = round(landed);
  }
  const seasonEnd = t;
  data.records.forEach((r, i) => push({ kind: 'record', id: `record-${r.key}`, dur: DUR[r.key], record: r.key, ride: r.ride, first: i === 0 }));
  if (data.podium.length > 0) push({ kind: 'carre', id: 'carre', dur: DUR.carre });
  if (data.favourites.length > 0) push({ kind: 'routes', id: 'routes', dur: DUR.routes });
  push({ kind: 'arrivee', id: 'arrivee', dur: DUR.arrivee });
  return { scenes, duration: t, rideStarts, seasonEnd };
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
const round = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * A smooth value through keys `[t, v]` (monotone cubic, Fritsch–Carlson): continuous speed at every
 * key and no overshoot, so the camera never stops or swings between two of them.
 */
export function track(keys: Array<[number, number]>): (t: number) => number {
  const n = keys.length;
  if (n === 0) return () => 0;
  if (n === 1) return () => keys[0][1];
  const h: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(Math.max(1e-6, keys[i + 1][0] - keys[i][0]));
    d.push((keys[i + 1][1] - keys[i][1]) / h[i]);
  }
  const m = keys.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const u = (t - keys[i][0]) / h[i];
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * keys[i][1] +
      (u3 - 2 * u2 + u) * h[i] * m[i] +
      (-2 * u3 + 3 * u2) * keys[i + 1][1] +
      (u3 - u2) * h[i] * m[i + 1]
    );
  };
}

/** Same numbers on every screen and in the MP4. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// Courses

/** Kilometres per % of the sheet edge. */
const KM_PER_PCT = 0.32;
/** Samples per ride course, evenly spaced along the road. */
export const COURSE_SAMPLES = 256;

export interface RideCourse {
  /** Flat [x, z, …] in km from Blanmont (x east, z south), `COURSE_SAMPLES` points. */
  points: Float32Array;
  /** False for a ride whose course is unknown: a circle of its true length stands in for it. */
  known: boolean;
}

/** Evenly spaced samples along a flat polyline. */
export function resample(flat: number[], count = COURSE_SAMPLES): Float32Array {
  const n = flat.length / 2;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(flat[2 * i] - flat[2 * i - 2], flat[2 * i + 1] - flat[2 * i - 1]));
  const total = cum[n - 1];
  const out = new Float32Array(count * 2);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const at = (i / (count - 1)) * total;
    while (j < n - 2 && cum[j + 1] < at) j++;
    const span = cum[j + 1] - cum[j] || 1;
    const p = clamp01((at - cum[j]) / span);
    out[2 * i] = lerp(flat[2 * j], flat[2 * j + 2], p);
    out[2 * i + 1] = lerp(flat[2 * j + 1], flat[2 * j + 3], p);
  }
  return out;
}

/** Angle of a day in the year, radians clockwise from north (1 January = 0). */
export function dayBearing(isoDate: string, year: number): number {
  const start = Date.UTC(year, 0, 1);
  const t = Date.parse(`${isoDate}T12:00:00Z`);
  const days = (Date.UTC(year + 1, 0, 1) - start) / 86_400_000;
  return Number.isNaN(t) ? 0 : clamp01((t - start) / 86_400_000 / days) * Math.PI * 2;
}

/**
 * The course of every ride, in km around Blanmont. A ride with no known course is drawn as what is
 * known of it: a loop of its true length that leaves Blanmont and comes back, turned toward its
 * day of the year. A perfect circle never passes for a road.
 */
export function rideCourses(data: YearFilmData): RideCourse[] {
  const known = new Map<number, Float32Array>();
  return data.rides.map((ride) => {
    const path = ride.course === null ? undefined : data.courses[ride.course];
    if (ride.course !== null && path && path.length >= 4) {
      let points = known.get(ride.course);
      if (!points) {
        points = resample(path.map((v) => (v - 50) * KM_PER_PCT));
        known.set(ride.course, points);
      }
      return { points, known: true };
    }
    const radius = Math.max(1, ride.distance) / (Math.PI * 2);
    const bearing = dayBearing(ride.isoDate, data.year);
    const cx = Math.sin(bearing) * radius;
    const cz = -Math.cos(bearing) * radius;
    const points = new Float32Array(COURSE_SAMPLES * 2);
    for (let i = 0; i < COURSE_SAMPLES; i++) {
      const a = (i / (COURSE_SAMPLES - 1)) * Math.PI * 2;
      // Starts at Blanmont, the point of the circle opposite its bearing.
      points[2 * i] = cx - Math.sin(bearing + a) * radius;
      points[2 * i + 1] = cz + Math.cos(bearing + a) * radius;
    }
    return { points, known: false };
  });
}

/** Radius around Blanmont (km) that holds `share` of everything ridden, for the camera. */
export function seasonReach(data: YearFilmData, courses: RideCourse[], share = 0.9): number {
  const all: Array<[number, number]> = [];
  courses.forEach((c, r) => {
    for (let i = 0; i < COURSE_SAMPLES; i += 8) all.push([Math.hypot(c.points[2 * i], c.points[2 * i + 1]), data.rides[r].riders]);
  });
  if (all.length === 0) return 14;
  all.sort((a, b) => a[0] - b[0]);
  const total = all.reduce((s, [, w]) => s + w, 0);
  let sum = 0;
  for (const [radius, w] of all) {
    sum += w;
    if (sum >= total * share) return Math.min(60, Math.max(9, radius));
  }
  return 14;
}

// ---------------------------------------------------------------------------------------------
// Points

/** The most points a frame draws; a bigger season prints one point for 2, 5, 10… km. */
export const MAX_GRAINS = { desktop: 150_000, phone: 80_000 } as const;

/** Kilometres each point stands for: 1 when the season fits in `max` points, else 2, 5, 10, 20… */
export function grainUnit(pelotonKm: number, max: number): number {
  for (let decade = 1; decade < 1e9; decade *= 10) {
    for (const k of [1, 2, 5]) if (pelotonKm / (k * decade) <= max) return k * decade;
  }
  return 1e9;
}

export interface Grains {
  count: number;
  /** Kilometres per point. */
  unit: number;
  /** Per point: ride index, place along the course (0–1), rider (0 … riders − 1), random 0–1. */
  ride: Float32Array;
  /** First point of each ride, plus the total at the end. Points are in ride order. */
  offsets: number[];
}

/**
 * Shares the season's kilometres out: every rider of every ride gets `distance / unit` points,
 * spread along the course. The rounding is spread too, so the total is the season's own.
 */
export function buildGrains(data: YearFilmData, max: number): Grains {
  const km = data.rides.reduce((s, r) => s + r.riders * r.distance, 0);
  const unit = grainUnit(Math.max(km, data.totals.pelotonKm), max);
  const count = Math.max(0, Math.round(data.totals.pelotonKm / unit));
  const random = prng(7);
  const ride = new Float32Array(count * 4);
  const offsets: number[] = [];
  const scale = km > 0 ? count / km : 0;
  let carried = 0;
  let k = 0;
  data.rides.forEach((r, i) => {
    offsets.push(k);
    for (let lane = 0; lane < r.riders; lane++) {
      carried += r.distance * scale;
      const n = Math.min(count, Math.round(carried)) - k;
      for (let j = 0; j < n; j++, k++) {
        ride[4 * k] = i;
        // Anywhere within its own kilometre, or the riders' points would line up across the road.
        ride[4 * k + 1] = (j + random()) / n;
        ride[4 * k + 2] = lane;
        ride[4 * k + 3] = random();
      }
    }
  });
  offsets.push(k);
  return { count: k, unit, ride, offsets };
}
