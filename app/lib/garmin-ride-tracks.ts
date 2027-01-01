import polyline from '@mapbox/polyline';
import territory from '@/app/data/territory.json';

/**
 * Courses of the club rides that have no catalog trace, read from one member's own Garmin rides
 * (the club's garmin-api cache on the nicode VPS). Used only by /annee/[year] to draw the ride
 * on the 3D sheet.
 *
 * The rider usually comes from home to the Place de la Féchère, rides the club loop and goes
 * home, and on some club days rides elsewhere. So a Garmin ride counts only when it leaves the
 * meeting point within a club departure window, and only the club part is kept: from that
 * departure, at most the day's distance, cut at the first return to the Place. Points close to
 * the activity's own start and end (home) end the segment, and no timestamp leaves this module.
 */

export type LatLon = [number, number];

/** Meeting point (Place de la Féchère). */
const MEETING: LatLon = [territory.center.lat, territory.center.lon];
/** Inside this radius the rider is « at the Place ». */
const AT_PLACE_M = 400;
/** A new pass of the Place starts once the rider was this far away. */
const LEFT_PLACE_M = 800;
/** Club departures (local time, minutes after midnight): 8h, 8h30, 9h (summer, Sunday), 13h (winter Saturday). */
const DEPARTURES = [8 * 60, 8 * 60 + 30, 9 * 60, 13 * 60];
/** Leaving the Place from 35 minutes before to 20 minutes after a departure counts as the club ride. */
const WINDOW_BEFORE = 35;
const WINDOW_AFTER = 20;
/** The day's distance from the calendar is a plan: allow 10 % more before cutting. */
const DISTANCE_SLACK = 1.1;
/** A return to the Place closes the loop only after this much riding. */
const MIN_LOOP_KM = 20;
/** The segment stops as soon as it comes this close to the activity's own start or end (the rider's home). */
const PRIVACY_M = 4000;
/** A segment shorter than this share of the day's distance is not the club loop (or was cut too early). */
const MIN_SHARE = 0.6;

const RAD = Math.PI / 180;
export function metres(a: LatLon, b: LatLon): number {
  const dLat = (b[0] - a[0]) * RAD;
  const dLon = (b[1] - a[1]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "2026-06-06T07:41:12" → minutes after midnight, read as written (Garmin's local time). */
function localMinutes(startLocal: string): number | null {
  const m = /T(\d{2}):(\d{2})/.exec(startLocal);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function inDepartureWindow(minutes: number): boolean {
  return DEPARTURES.some((d) => minutes >= d - WINDOW_BEFORE && minutes <= d + WINDOW_AFTER);
}

/**
 * The club part of one Garmin ride, or null when the ride is not the club ride of the day.
 * `seconds[i]` = seconds since the first point (Garmin's `t`), one per point.
 */
export function clubSegment(points: LatLon[], seconds: number[] | null, startLocal: string, rideKm: number): LatLon[] | null {
  const start = localMinutes(startLocal);
  if (points.length < 2 || !seconds || seconds.length !== points.length || start === null) return null;

  // The departure: the last point of a pass at the Place, left inside a departure window.
  let departure = -1;
  for (let i = 0; i < points.length; i++) {
    if (metres(points[i], MEETING) < AT_PLACE_M) {
      const next = points[i + 1];
      const leaving = !next || metres(next, MEETING) >= AT_PLACE_M;
      if (leaving && inDepartureWindow(start + seconds[i] / 60)) {
        departure = i;
        break;
      }
    }
  }
  if (departure < 0) return null;

  const budget = Math.max(MIN_LOOP_KM, rideKm) * 1000 * DISTANCE_SLACK;
  const home = [points[0], points[points.length - 1]];
  const out: LatLon[] = [];
  let ridden = 0;
  let away = false;
  for (let i = departure; i < points.length; i++) {
    if (i > departure) ridden += metres(points[i - 1], points[i]);
    if (ridden > budget) break;
    const atPlace = metres(points[i], MEETING);
    if (atPlace > LEFT_PLACE_M) away = true;
    if (away && atPlace < AT_PLACE_M && ridden > MIN_LOOP_KM * 1000) {
      out.push(points[i]);
      break;
    }
    if (home.some((h) => metres(points[i], h) < PRIVACY_M)) break;
    out.push(points[i]);
  }
  return out.length >= 2 && ridden >= Math.max(MIN_LOOP_KM * 1000, budget * MIN_SHARE) ? out : null;
}

interface GarminActivity {
  activity_id: number;
  start_time_local: string;
  type_key: string;
  distance_m: number | null;
}

interface GarminTrack {
  activity_id: number;
  track: { poly: string; t: number[] | null };
}

const TIMEOUT_MS = 8000;
/** Garmin rides change at most a few times a day; the year page rebuilds hourly. */
const REVALIDATE_S = 6 * 3600;
/**
 * Rides asked for in one request. A ride weighs about 120 KB and Next refuses to keep an answer
 * over 2 MB, so a bigger group would be downloaded again at each visit.
 */
const TRACKS_PER_REQUEST = 8;

async function api<T>(path: string): Promise<T> {
  const base = process.env.GARMIN_API_URL || 'https://garmin-api.nicode.eu';
  const res = await fetch(`${base}${path}`, {
    headers: { Authorization: `Bearer ${process.env.GARMIN_API_TOKEN}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: REVALIDATE_S },
  });
  if (!res.ok) throw new Error(`garmin-api ${path.split('?')[0]}: ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

/**
 * Club part of the Garmin ride of each date (ISO day → points), for the rides given with their
 * planned distance. Empty when garmin-api is not configured or does not answer: the page then
 * draws those rides without a course, as before.
 */
export async function garminRideTracks(year: number, rides: Array<{ isoDate: string; distance: number }>): Promise<Map<string, LatLon[]>> {
  const result = new Map<string, LatLon[]>();
  if (!process.env.GARMIN_API_TOKEN || rides.length === 0) return result;
  try {
    const activities = await api<GarminActivity[]>(
      `/v1/activities?from=${year}-01-01&to=${year}-12-31&sport=bike&limit=500&order=asc`
    );
    const outdoor = activities.filter((a) => !/virtual|indoor/.test(a.type_key));
    const wanted = new Map<number, { isoDate: string; distance: number; startLocal: string }>();
    for (const ride of rides) {
      // Several rides that day: the longest is the one that can hold the club loop.
      const best = outdoor
        .filter((a) => a.start_time_local.startsWith(ride.isoDate))
        .sort((a, b) => (b.distance_m ?? 0) - (a.distance_m ?? 0))[0];
      if (best) wanted.set(best.activity_id, { ...ride, startLocal: best.start_time_local });
    }
    const ids = [...wanted.keys()];
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += TRACKS_PER_REQUEST) chunks.push(ids.slice(i, i + TRACKS_PER_REQUEST));
    const tracks = (await Promise.all(chunks.map((c) => api<GarminTrack[]>(`/v1/tracks?ids=${c.join(',')}`)))).flat();
    for (const { activity_id: id, track } of tracks) {
      const ride = wanted.get(id);
      if (!ride || !track?.poly) continue;
      let points: LatLon[];
      try {
        points = polyline.decode(track.poly) as LatLon[];
      } catch {
        continue;
      }
      const segment = clubSegment(points, track.t, ride.startLocal, ride.distance);
      if (segment) result.set(ride.isoDate, segment);
    }
  } catch (error) {
    console.warn('[annee] Garmin ride tracks unavailable:', (error as Error).message);
  }
  return result;
}
