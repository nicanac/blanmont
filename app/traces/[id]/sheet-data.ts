import polylineCodec from '@mapbox/polyline';
import { getMembers, getFeedbackForTrace, getCalendarEvents, getPhotoAlbums } from '../../lib/firebase';
import { albumsForSheet, albumsForTrace, ridesForTrace } from '../../lib/trace-links';
import { fetchWindAlong, getRideWeather } from '../../lib/weather';
import { withLivePhotos } from '../../lib/avatar';
import { arrivalHour, windArrows, windMarks, windShares } from '../../features/traces/lib/wind-along';
import type { RouteWindReading } from '../../features/traces/lib/wind-along';
import type { Feedback, Trace } from '../../types';
import type { ReviewAuthor } from './FeedbackList';

/**
 * Data of the route sheet (/traces/[id]) that the page does NOT wait for: each loader returns a
 * promise the page starts at once and hands to a `<Suspense>` part, so the cartouche, the map
 * and the profile render first and these stream in behind their skeletons.
 */

/** Today in Brussels (YYYY-MM-DD): the day the wind is read for and rides are split on. */
export function todayBrusselsIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Route points of an encoded polyline, finite ones only; none when it does not decode. */
export function decodeRoute(encoded?: string): [number, number][] {
  if (!encoded) return [];
  try {
    return (polylineCodec.decode(encoded) as [number, number][]).filter(
      ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
    );
  } catch {
    return [];
  }
}

/** Today's wind at Blanmont for the 9:00 departure, or null when the forecast is unavailable. */
async function blanmontWind(todayIso: string): Promise<RouteWindReading['wind']> {
  try {
    const weather = await getRideWeather(todayIso, '09:00');
    return weather && weather.isAvailable
      ? {
          speed: Math.round(weather.windSpeed),
          direction: Math.round(weather.windDirection),
          cardinal: weather.windCardinal,
        }
      : null;
  } catch {
    return null;
  }
}

/** No wind to show: the map draws without its overlay. */
export const NO_WIND: RouteWindReading = { wind: null, arrows: [], shares: null };

/**
 * Today's wind along the route: a mark every 10 km, read against the forecast at that place and
 * at the hour the riders get there (9:00 start, club pace); the day's wind at Blanmont stands in
 * where the along-route forecast is missing. Two Open-Meteo calls (up to 4 s each), so the map
 * never waits for it. Never rejects: a failed forecast is a map without wind.
 */
export async function loadRouteWind(
  routePoints: [number, number][],
  todayIso: string
): Promise<RouteWindReading> {
  try {
    const marks = windMarks(routePoints);
    const [wind, perMarkWind] = await Promise.all([
      blanmontWind(todayIso),
      marks.length
        ? fetchWindAlong(marks.map((m) => ({ lat: m.lat, lon: m.lon, hour: arrivalHour(m.km) })), todayIso)
        : Promise.resolve(null),
    ]);
    const arrows = windArrows(
      marks,
      perMarkWind,
      wind ? { fromDeg: wind.direction, speedKmh: wind.speed } : null
    );
    const shares = arrows.length ? windShares(routePoints, arrows) : null;
    return { wind, arrows, shares };
  } catch {
    return NO_WIND;
  }
}

export interface TraceLinksData {
  rides: ReturnType<typeof ridesForTrace>;
  albums: ReturnType<typeof albumsForSheet>;
}

/** Rides that follow this trace and the albums of those rides (linked, then suggested). */
export async function loadTraceLinks(trace: Trace, todayIso: string): Promise<TraceLinksData> {
  const [events, galleryAlbums] = await Promise.all([getCalendarEvents(), getPhotoAlbums()]);
  const rides = ridesForTrace(trace.id, events, todayIso);
  const albums = albumsForSheet(albumsForTrace({ trace, rides, albums: galleryAlbums }));
  return { rides, albums };
}

export interface TraceReviewsData {
  /** Reviews with each author's current photo (#528). */
  feedback: Feedback[];
  authors: Record<string, ReviewAuthor>;
  /** Average rating, null without reviews. */
  average: number | null;
}

/**
 * Members' reviews of the trace. The member record's current photo is laid over every review:
 * the copy saved on a review comes from the login cookie at write time and goes stale after a
 * portrait update (#528).
 */
export async function loadTraceReviews(traceId: string): Promise<TraceReviewsData> {
  const feedbackList = await getFeedbackForTrace(traceId);
  const members = feedbackList.length > 0 ? await getMembers() : [];
  const feedback = withLivePhotos(feedbackList, members);
  const membersById = new Map(members.map((m) => [m.id, m]));
  const authors: Record<string, ReviewAuthor> = {};
  for (const fb of feedback) {
    if (!fb.memberId) continue;
    const member = membersById.get(fb.memberId);
    const authorName = member?.name || fb.memberName;
    if (!authorName) continue;
    authors[fb.memberId] = fb.memberPhotoUrl
      ? { name: authorName, photoUrl: fb.memberPhotoUrl }
      : { name: authorName };
  }
  const average = feedbackList.length
    ? feedbackList.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedbackList.length
    : null;
  return { feedback, authors, average };
}
