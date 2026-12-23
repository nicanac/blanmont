import polyline from '@mapbox/polyline';
import type { CalendarEvent, Feedback, Member, SaturdayRide, Trace, Vote } from '@/app/types';
import type { LeaderboardEntry } from './firebase/leaderboard';
import type { EventAttendance } from './firebase/attendance';
import { computeClubStatistics, matchEventWithTrace, MONTH_NAMES_FR } from './clubStatistics';
import { projectToSheet } from '@/app/components/carte/territory';

/**
 * The club's season told as a story (/annee/[year]): one pure model built from the same
 * numbers as the admin statistics (`computeClubStatistics`), plus what the 3D sheet needs to
 * plot every ride of the year on the territory. Serialisable, so the server page hands it to
 * the client view as is; member data stays limited to what /leaderboard already prints.
 */

/** One ride of the season (a calendar date with at least one Carré Vert tick). */
export interface YearReviewRide {
  isoDate: string;
  /** 1–12 */
  month: number;
  /** "14 juin" */
  dayLabel: string;
  location: string;
  distance: number;
  elevation: number;
  riders: number;
  /** Key in `YearReview.routes`, null when the ride has no catalog trace with a drawable course. */
  routeId: string | null;
}

/** A catalog course ridden at least once this season, in sheet coordinates. */
export interface YearReviewRoute {
  id: string;
  name: string;
  distance: number;
  elevation: number;
  /** Times the club rode it this season. */
  rides: number;
  /** Flat [x0, y0, x1, y1, …] in % of the 32 km sheet edge (Blanmont = 50/50), one decimal. */
  path: number[];
  /** `catalog` = a trace of the library; `gps` = the club part of a member's GPS ride that day (no catalog trace). */
  source: 'catalog' | 'gps';
}

export interface YearReviewMonth {
  /** 1–12 */
  index: number;
  name: string;
  rides: number;
  attendance: number;
  pelotonKm: number;
}

export interface YearReviewRecord {
  /** Index in `YearReview.rides`. */
  ride: number;
  value: number;
}

export interface YearReview {
  year: number;
  totals: {
    rides: number;
    attendances: number;
    pelotonKm: number;
    pelotonElevation: number;
    avgPeloton: number;
    avgDistance: number;
    earthLaps: number;
    everest: number;
    activeMembers: number;
    totalMembers: number;
    /** Distinct catalog courses ridden. */
    courses: number;
    votes: number;
  };
  months: YearReviewMonth[];
  /** Busiest month by attendance, null without rides. */
  peakMonth: number | null;
  rides: YearReviewRide[];
  routes: Record<string, YearReviewRoute>;
  records: {
    biggestPeloton: YearReviewRecord | null;
    longest: YearReviewRecord | null;
    toughest: YearReviewRecord | null;
  };
  podium: Array<{ rank: number; name: string; rides: number; percent: number; group?: string }>;
  possibleCarres: number;
  tiers: { or: number; argent: number; bronze: number; peloton: number; occasionnel: number };
  /** Most ridden courses of the season, at most 5. */
  favouriteRoutes: string[];
  /** Best rated courses among the ones reviewed this season, at most 3. */
  topRated: Array<{ id: string; name: string; rating: number; reviews: number }>;
  groups: Array<{ group: string; riders: number; percent: number }>;
}

/** Most points kept per course: a 100 km loop still reads as a road at this density. */
export const MAX_PATH_POINTS = 180;

const dayFormat = new Intl.DateTimeFormat('fr-BE', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Brussels',
});

/** "14 juin", "1er août" for an ISO date, read at noon so the Brussels day never shifts. */
export function frenchDay(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? isoDate : dayFormat.format(date).replace(/^1 /, '1er ');
}

/**
 * Encoded polyline → flat sheet coordinates, thinned to at most `max` points by even stride
 * (start and end kept). Null when the course cannot be drawn.
 */
export function sheetPath(encoded: string | undefined, max = MAX_PATH_POINTS): number[] | null {
  if (!encoded) return null;
  let points: [number, number][];
  try {
    points = polyline.decode(encoded) as [number, number][];
  } catch {
    return null;
  }
  return sheetPathOf(points, max);
}

/** [lat, lon] points → flat sheet coordinates, thinned like `sheetPath`. */
export function sheetPathOf(points: Array<[number, number]>, max = MAX_PATH_POINTS): number[] | null {
  const kept = points.filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
  if (kept.length < 2) return null;
  const stride = Math.max(1, (kept.length - 1) / (Math.max(2, max) - 1));
  const out: number[] = [];
  let last = -1;
  for (let f = 0; f < kept.length - 1e-9; f += stride) {
    const i = Math.round(f);
    if (i === last) continue;
    last = i;
    const { x, y } = projectToSheet(kept[i][0], kept[i][1]);
    out.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  }
  if (last !== kept.length - 1) {
    const { x, y } = projectToSheet(kept[kept.length - 1][0], kept[kept.length - 1][1]);
    out.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  }
  return out;
}

/**
 * Rides without a catalog trace that a member's GPS ride covers (ISO day → club part of the ride,
 * see garmin-ride-tracks.ts) get that course, drawn like the others. They stay out of the course
 * counts and the favourites, which are about the catalog.
 */
export function withGpsCourses(review: YearReview, tracks: Map<string, Array<[number, number]>>): YearReview {
  if (tracks.size === 0) return review;
  const routes = { ...review.routes };
  const rides = review.rides.map((ride) => {
    const points = ride.routeId ? undefined : tracks.get(ride.isoDate);
    const path = points ? sheetPathOf(points) : null;
    if (!path) return ride;
    const id = `gps-${ride.isoDate}`;
    routes[id] = { id, name: ride.location, distance: ride.distance, elevation: ride.elevation, rides: 1, path, source: 'gps' };
    return { ...ride, routeId: id };
  });
  return { ...review, rides, routes };
}

/** Centre of a course's bounding box in sheet %, clamped to the sheet. */
export function pathCentre(path: number[]): { x: number; y: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < path.length; i += 2) {
    minX = Math.min(minX, path[i]);
    maxX = Math.max(maxX, path[i]);
    minY = Math.min(minY, path[i + 1]);
    maxY = Math.max(maxY, path[i + 1]);
  }
  if (!Number.isFinite(minX)) return { x: 50, y: 50 };
  const clamp = (v: number): number => Math.min(95, Math.max(5, v));
  return { x: clamp((minX + maxX) / 2), y: clamp((minY + maxY) / 2) };
}

/**
 * A course's name as a person would say it: trace files arrive with export numbers, « Copie de » and
 * their own distance and climb glued on (« Copie de TOUR … 133 KMS 1343 m-15556897-25152540 »).
 */
export function courseName(raw: string): string {
  const clean = raw
    .replace(/(?:[-_ ]\d{7,})+$/, '')
    .replace(/^copie de\s+/i, '')
    .replace(/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:km?s?|m)(?:\s*d?\+)?(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean || raw.trim();
}

function inYear(iso: string | undefined, year: number): boolean {
  return typeof iso === 'string' && iso.startsWith(`${year}-`);
}

export function buildYearReview(params: {
  year: number;
  entries: LeaderboardEntry[];
  events: CalendarEvent[];
  allAttendance: EventAttendance[];
  traces: Trace[];
  members: Member[];
  saturdayRides: SaturdayRide[];
  votes: Vote[];
  feedback: Feedback[];
}): YearReview {
  const { year, events, traces, feedback } = params;
  const stats = computeClubStatistics({ ...params, selectedYear: String(year) });
  const t = stats.telemetry;

  const eventsByDate = new Map<string, CalendarEvent>();
  for (const evt of events) if (evt.isoDate) eventsByDate.set(evt.isoDate, evt);

  const routes: Record<string, YearReviewRoute> = {};
  const undrawable = new Set<string>();
  const rides: YearReviewRide[] = stats.weeklyDistribution.map((pt) => {
    const evt = eventsByDate.get(pt.isoDate);
    const trace = evt ? matchEventWithTrace(evt, traces) : undefined;
    let routeId: string | null = null;
    if (trace && !undrawable.has(trace.id)) {
      if (!routes[trace.id]) {
        const path = sheetPath(trace.polyline);
        if (path) {
          routes[trace.id] = {
            id: trace.id,
            name: courseName(trace.name),
            distance: Math.round(trace.distance || pt.distance),
            elevation: Math.round(trace.elevation || pt.elevation),
            rides: 0,
            path,
            source: 'catalog',
          };
        } else {
          undrawable.add(trace.id);
        }
      }
      if (routes[trace.id]) {
        routes[trace.id].rides++;
        routeId = trace.id;
      }
    }
    return {
      isoDate: pt.isoDate,
      month: pt.month,
      dayLabel: frenchDay(pt.isoDate),
      location: evt?.location?.trim() || 'Sortie du club',
      distance: Math.round(pt.distance),
      elevation: Math.round(pt.elevation),
      riders: pt.count,
      routeId,
    };
  });

  const record = (score: (r: YearReviewRide) => number): YearReviewRecord | null => {
    let best: YearReviewRecord | null = null;
    rides.forEach((r, i) => {
      const value = score(r);
      if (value > 0 && (!best || value > best.value)) best = { ride: i, value };
    });
    return best;
  };

  const months: YearReviewMonth[] = stats.monthlyData.map((m) => ({
    index: m.monthIndex,
    name: MONTH_NAMES_FR[m.monthIndex - 1],
    rides: m.eventCount,
    attendance: m.totalAttendance,
    pelotonKm: Math.round(m.pelotonKm),
  }));
  const peak = months.reduce<YearReviewMonth | null>(
    (best, m) => (m.attendance > 0 && (!best || m.attendance > best.attendance) ? m : best),
    null
  );

  const favouriteRoutes = Object.values(routes)
    .sort((a, b) => b.rides - a.rides || a.name.localeCompare(b.name, 'fr'))
    .slice(0, 5)
    .map((r) => r.id);

  // Ratings left during the season only.
  const tracesById = new Map(traces.map((tr) => [tr.id, tr]));
  const ratings = new Map<string, number[]>();
  for (const f of feedback) {
    if (!inYear(f.createdAt, year) || typeof f.rating !== 'number' || !tracesById.has(f.traceId)) continue;
    ratings.set(f.traceId, [...(ratings.get(f.traceId) ?? []), f.rating]);
  }
  const topRated = Array.from(ratings.entries())
    .map(([id, list]) => ({
      id,
      name: courseName(tracesById.get(id)!.name),
      rating: Math.round((list.reduce((s, v) => s + v, 0) / list.length) * 10) / 10,
      reviews: list.length,
    }))
    .sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)
    .slice(0, 3);

  const groups = stats.groupDynamics.groupStats
    .filter((g) => g.count > 0)
    .map((g) => ({ group: g.group, riders: g.count, percent: g.percentOfTotal }));

  return {
    year,
    totals: {
      rides: t.officialRidesCount,
      attendances: t.totalAttendances,
      pelotonKm: Math.round(t.totalPelotonKm),
      pelotonElevation: Math.round(t.totalPelotonElevation),
      avgPeloton: t.avgPelotonSize,
      avgDistance: t.avgRideDistance,
      earthLaps: t.earthLapsEquivalent,
      everest: t.everestEquivalent,
      activeMembers: stats.carreVert.activeMembers,
      totalMembers: stats.carreVert.totalMembers,
      courses: Object.keys(routes).length,
      votes: stats.democracy.totalVotes,
    },
    months,
    peakMonth: peak?.index ?? null,
    rides,
    routes,
    records: {
      biggestPeloton: record((r) => r.riders),
      longest: record((r) => r.distance),
      // Without a trace the climb is only 8 m per km of a planned distance: an estimate holds no record.
      toughest: record((r) => (r.routeId ? r.elevation : 0)),
    },
    podium: stats.carreVert.podium,
    possibleCarres: stats.carreVert.totalPossibleCarres,
    tiers: stats.carreVert.tiersDistribution,
    favouriteRoutes,
    topRated,
    groups,
  };
}

/** What a visitor reads in place of a member's name on the podium. */
export const HIDDEN_PODIUM_NAME = 'Membre du club';

/** The review with the podium's names taken out, for the public page and its film. */
export function withoutPodiumNames(review: YearReview): YearReview {
  return { ...review, podium: review.podium.map((p) => ({ ...p, name: HIDDEN_PODIUM_NAME })) };
}

/** First year the review can show, and the season to open on a given day (January still tells last year). */
export const FIRST_REVIEW_YEAR = 2015;
export function defaultReviewYear(now: Date = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}
export function isReviewYear(value: string, now: Date = new Date()): boolean {
  if (!/^\d{4}$/.test(value)) return false;
  const y = Number(value);
  return y >= FIRST_REVIEW_YEAR && y <= now.getFullYear();
}
