/**
 * Server-side resolution of a calendar trace link into a drawable route:
 * name, distance, elevation gain and a simplified polyline for `MapPreview`.
 *
 * Sources:
 * - Garmin Connect course links (what the club uses): the public course embed
 *   (`connect.garmin.com/embed/course/<id>`) carries the course in its Next.js
 *   flight payload. Undocumented, so any change on Garmin's side only drops the
 *   preview: callers fall back to the plain link.
 * - Direct `.gpx` files: downloaded and parsed.
 * - Komoot tour pages (shared tours): the page boots its React app with the whole tour
 *   (`kmtBoot.setProps("…")`, JSON in a JS string): name, distance, climb and every point.
 *   Undocumented too: a page that is private, blocked or changed only drops the preview.
 * - Strava pages: no public geometry, link only (null).
 */
import polylineCodec from '@mapbox/polyline';
import {
  extractElevationProfile,
  isAllowedGpxUrl,
  isWebPageUrl,
  parseGpx,
  readTextCapped,
  trackStats,
  type TrackLine,
} from './gpx-track';
import { isWebUiLink } from './urlUtils';
import { buildGpx } from './gpx-build';
import { decimate, encodeTrackPolyline, MAX_PREVIEW_POINTS } from './polyline';

// Re-exported: callers and tests read them from here.
export { decimate, MAX_PREVIEW_POINTS };

export interface TraceRoute {
  /** Course or track name, when the source has one. */
  name?: string;
  /** Total length, km. */
  distanceKm: number;
  /** Positive elevation gain, m (absent when the source has no elevation). */
  elevationM?: number;
  /** Simplified track, Google encoded polyline (precision 5), for `MapPreview`. */
  polyline: string;
}

const FETCH_TIMEOUT_MS = 6000;
/** The course may be edited until the ride: refresh at most hourly. */
const REVALIDATE_SECONDS = 3600;
const FETCH_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)' };

/** Garmin Connect course id from a course link (`/modern/course/1`, `/app/course/1`, embeds). */
export function garminCourseId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'connect.garmin.com') return null;
    const match = parsed.pathname.match(/\/course\/(?:embed\/)?(\d+)(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Komoot tour id from a tour link: `/tour/1`, `/fr-fr/tour/1`, any `komoot.<tld>` host.
 * Only https links on a Komoot host qualify, so nothing else is ever fetched.
 */
export function komootTourId(url: string): string | null {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (protocol !== 'https:' || !/(^|\.)komoot\.[a-z]+$/i.test(hostname)) return null;
    const match = pathname.match(/^(?:\/[a-z]{2}-[a-z]{2})?\/tour\/(\d+)\/?$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/** The public page of a tour. A shared tour needs its `share_token`, so it is carried over. */
function komootTourPageUrl(url: string, tourId: string): string {
  const token = new URL(url).searchParams.get('share_token');
  const query = token ? `?share_token=${encodeURIComponent(token)}` : '';
  return `https://www.komoot.com/tour/${tourId}${query}`;
}

/** Encodes [lat, lon] points for `MapPreview` (`summaryPolyline`). */
function encode(latLngs: [number, number][]): string {
  return polylineCodec.encode(decimate(latLngs));
}

/** Concatenated strings pushed by `self.__next_f.push([1, "…"])` in a Next.js page. */
function nextFlightPayload(html: string): string {
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let flight = '';
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    try {
      flight += JSON.parse(match[1]) as string;
    } catch {
      // A chunk that is not a plain JSON string: skip it.
    }
  }
  return flight;
}

/** The JSON object that starts at `start` (a `{`), or null when it is unbalanced. */
function sliceObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

interface GarminCourse {
  courseName?: unknown;
  description?: unknown;
  distanceMeter?: unknown;
  elevationGainMeter?: unknown;
  activityTypePk?: unknown;
  geoPoints?: unknown;
}

/** Terrain of a trace (`Trace['surfaceType']`). */
export type RouteSurfaceType = 'route' | 'gravel' | 'vtt' | 'mixte';

/** Garmin activity type ids of a course: 10 road biking, 143 gravel, 5 mountain biking. */
const GARMIN_SURFACE: Record<number, RouteSurfaceType> = { 10: 'route', 143: 'gravel', 5: 'vtt' };

/** Komoot sports: racebike = road, mtb_easy = gravel, mtb / mtb_advanced = MTB (e-bike variants too). */
export function komootSurfaceType(sport: unknown): RouteSurfaceType | undefined {
  if (typeof sport !== 'string') return undefined;
  const base = sport.replace(/^e_/, '');
  if (base === 'racebike') return 'route';
  if (base === 'mtb_easy') return 'gravel';
  if (base === 'mtb' || base === 'mtb_advanced') return 'vtt';
  return undefined;
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The course object of a Garmin Connect course embed page, or null. */
function readGarminCourse(html: string): GarminCourse | null {
  const flight = nextFlightPayload(html);
  const key = '"course":{';
  const at = flight.indexOf(key);
  if (at < 0) return null;
  const json = sliceObject(flight, at + key.length - 1);
  if (!json) return null;
  try {
    return JSON.parse(json) as GarminCourse;
  } catch {
    return null;
  }
}

const courseName = (course: GarminCourse): string =>
  typeof course.courseName === 'string' ? course.courseName.replace(/_/g, ' ').trim() : '';

/** Full extracted details from a Komoot tour page or Garmin course embed. */
export interface ExtractedRouteDetails {
  name?: string;
  distanceKm?: number;
  elevationM?: number;
  /** Track points in GeoJSON order `[lon, lat, ele?]`. */
  points: number[][];
  photoUrl?: string;
  /** Terrain, when the source states the sport (Garmin activity type, Komoot sport). */
  surfaceType?: RouteSurfaceType;
  /** The author's description of the route, when the source has one. */
  description?: string;
}

/** Extracts a direct cover image URL from Komoot `og:image` metadata, rejecting web pages. */
export function extractKomootOgImage(html: string): string | null {
  const match =
    html.match(/property=['"]og:image['"][^>]*content=['"]([^'"]+)['"]/i) ??
    html.match(/content=['"]([^'"]+)['"][^>]*property=['"]og:image['"]/i);
  const candidate = match?.[1]?.replace(/&amp;/gi, '&').trim();
  if (!candidate || isWebPageUrl(candidate)) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? candidate : null;
  } catch {
    return null;
  }
}

function extractKomootInlineElevation(html: string): number | undefined {
  const match =
    html.match(/\\"elevation_up\\":([\d.]+)/) ?? html.match(/"elevation_up":([\d.]+)/);
  if (!match) return undefined;
  const value = Math.round(parseFloat(match[1]));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Extracts full route points (`[lon, lat, ele?]`), distance, climb and cover photo from a Garmin embed page. */
export function extractGarminCourseDetails(html: string): ExtractedRouteDetails | null {
  const course = readGarminCourse(html);
  if (!course || !Array.isArray(course.geoPoints)) return null;

  const points: number[][] = course.geoPoints
    .filter(
      (p: { latitude?: unknown; longitude?: unknown }) =>
        isFiniteNumber(p?.latitude) && isFiniteNumber(p?.longitude)
    )
    .map((p: { latitude: number; longitude: number; elevation?: unknown }) =>
      isFiniteNumber(p.elevation) ? [p.longitude, p.latitude, p.elevation] : [p.longitude, p.latitude]
    );
  if (points.length < 2 || !isFiniteNumber(course.distanceMeter)) return null;

  const description = typeof course.description === 'string' ? course.description.trim() : '';
  return {
    name: courseName(course) || undefined,
    distanceKm: course.distanceMeter / 1000,
    elevationM: isFiniteNumber(course.elevationGainMeter)
      ? Math.round(course.elevationGainMeter)
      : undefined,
    points,
    surfaceType: isFiniteNumber(course.activityTypePk) ? GARMIN_SURFACE[course.activityTypePk] : undefined,
    description: description || undefined,
  };
}

/**
 * Extracts the course from a Garmin Connect course embed page.
 * Only the name, distance, elevation gain and points are read (never the owner).
 */
export function parseGarminCourse(html: string): TraceRoute | null {
  const details = extractGarminCourseDetails(html);
  if (!details) return null;
  return {
    name: details.name,
    distanceKm: details.distanceKm ?? 0,
    elevationM: details.elevationM,
    polyline: encode(details.points.map((p) => [p[1], p[0]] as [number, number])),
  };
}

/** Route of a parsed GPX file, or null when it has no usable track. */
export function gpxRoute(gpxText: string): TraceRoute | null {
  const parsed = parseGpx(gpxText);
  if (!parsed) return null;
  const lines = parsed.lines.filter((l: TrackLine) => l.length > 0);
  const latLngs = lines.flat().map((c) => [c[1], c[0]] as [number, number]);
  if (latLngs.length < 2) return null;

  const { distanceM, elevationM } = trackStats(lines);
  const hasElevation = lines.some((l) => l.some((c) => c.length > 2));
  return {
    name: parsed.name,
    distanceKm: distanceM / 1000,
    elevationM: hasElevation ? Math.round(elevationM) : undefined,
    polyline: encode(latLngs),
  };
}

/**
 * The whole Garmin course as a GPX file (every point, with elevation when Garmin has it),
 * or null: what Garmin Connect's own "Export GPX" gives, without a Garmin account (#246).
 */
export function garminCourseGpx(html: string): { name: string; gpx: string } | null {
  const course = readGarminCourse(html);
  if (!course || !Array.isArray(course.geoPoints)) return null;
  const points = course.geoPoints
    .filter(
      (p: { latitude?: unknown; longitude?: unknown }) =>
        isFiniteNumber(p?.latitude) && isFiniteNumber(p?.longitude)
    )
    .map((p: { latitude: number; longitude: number; elevation?: unknown }) =>
      isFiniteNumber(p.elevation) ? [p.longitude, p.latitude, p.elevation] : [p.longitude, p.latitude]
    );
  if (points.length < 2) return null;
  const name = courseName(course) || 'Parcours Blanmont';
  return { name, gpx: buildGpx(name, points) };
}

interface KomootTour {
  name?: unknown;
  distance?: unknown;
  elevation_up?: unknown;
  sport?: unknown;
  _embedded?: { coordinates?: { items?: unknown } };
}

/** The props the tour page boots with: `kmtBoot.setProps("<JSON as a JS string>")`. */
function komootProps(html: string): unknown {
  const key = 'kmtBoot.setProps(';
  const start = html.indexOf(key) + key.length;
  if (start < key.length || html[start] !== '"') return null;
  let end = start + 1;
  while (end < html.length && html[end] !== '"') end += html[end] === '\\' ? 2 : 1;
  try {
    return JSON.parse(JSON.parse(html.slice(start, end + 1)) as string);
  } catch {
    return null;
  }
}

/** The tour object (the one that carries its coordinates) somewhere in the page props. */
function findKomootTour(node: unknown, depth = 0): KomootTour | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  const record = node as KomootTour & Record<string, unknown>;
  if (Array.isArray(record._embedded?.coordinates?.items)) return record;
  for (const child of Object.values(record)) {
    const found = findKomootTour(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/** The tour of a Komoot tour page with its points as [lon, lat, alt?], or null. */
function readKomootTour(html: string): { tour: KomootTour; points: number[][] } | null {
  const tour = findKomootTour(komootProps(html));
  const items = tour?._embedded?.coordinates?.items;
  if (!tour || !Array.isArray(items)) return null;
  const points = items
    .filter(
      (p: { lat?: unknown; lng?: unknown }) => isFiniteNumber(p?.lat) && isFiniteNumber(p?.lng)
    )
    .map((p: { lat: number; lng: number; alt?: unknown }) =>
      isFiniteNumber(p.alt) ? [p.lng, p.lat, p.alt] : [p.lng, p.lat]
    );
  return points.length >= 2 ? { tour, points } : null;
}

const komootName = (tour: KomootTour): string =>
  typeof tour.name === 'string' ? tour.name.trim() : '';

/**
 * Extracts route details (points `[lon, lat, ele?]`, distance, elevation, cover photo)
 * from a Komoot tour HTML page. Returns partial details when only photo/elevation exist.
 */
export function extractKomootTourDetails(html: string): ExtractedRouteDetails | null {
  const photoUrl = extractKomootOgImage(html) ?? undefined;
  const read = readKomootTour(html);
  if (!read) {
    const inlineEle = extractKomootInlineElevation(html);
    if (!photoUrl && !inlineEle) return null;
    return { points: [], elevationM: inlineEle, photoUrl };
  }

  const { tour, points } = read;
  const stats = trackStats([points]);
  const distanceM = isFiniteNumber(tour.distance) ? tour.distance : stats.distanceM;
  const elevationM = isFiniteNumber(tour.elevation_up)
    ? Math.round(tour.elevation_up)
    : stats.elevationM > 0
      ? Math.round(stats.elevationM)
      : extractKomootInlineElevation(html);

  return {
    name: komootName(tour) || undefined,
    distanceKm: distanceM > 0 ? distanceM / 1000 : undefined,
    elevationM,
    points,
    photoUrl,
    surfaceType: komootSurfaceType(tour.sport),
  };
}

/**
 * Extracts the tour from a Komoot tour page: name, distance, climb and a simplified track.
 * Only the tour itself is read (never its author).
 */
export function parseKomootTour(html: string): TraceRoute | null {
  const read = readKomootTour(html);
  if (!read) return null;
  const { tour, points } = read;
  const distanceM = isFiniteNumber(tour.distance)
    ? tour.distance
    : trackStats([points]).distanceM;
  if (!(distanceM > 0)) return null;
  return {
    name: komootName(tour) || undefined,
    distanceKm: distanceM / 1000,
    elevationM: isFiniteNumber(tour.elevation_up) ? Math.round(tour.elevation_up) : undefined,
    polyline: encode(points.map((p) => [p[1], p[0]] as [number, number])),
  };
}

/**
 * The whole Komoot tour as a GPX file (every point, with altitude when Komoot has it), or null:
 * what Komoot's "Download GPX" gives, without a Komoot login (same idea as Garmin's, #246).
 */
export function komootTourGpx(html: string): { name: string; gpx: string } | null {
  const read = readKomootTour(html);
  if (!read) return null;
  const name = komootName(read.tour) || 'Parcours Blanmont';
  return { name, gpx: buildGpx(name, read.points) };
}

async function fetchText(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<string | null> {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    next: { revalidate: REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) return null;
  return readTextCapped(res);
}

async function fetchTextWithRetry(url: string, timeoutMs = 10_000): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const html = await fetchText(url, timeoutMs);
      if (html !== null || attempt === 1) return html;
      // HTTP non-2xx (e.g. 403/404) is deterministic — do not retry.
      return null;
    } catch {
      if (attempt === 1) return null;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  return null;
}

/** Fetches full Komoot tour details (with retry on transient network timeout). Never throws. */
export async function fetchKomootTourDetails(url: string): Promise<ExtractedRouteDetails | null> {
  try {
    const tourId = komootTourId(url);
    if (!tourId) return null;
    const html = await fetchTextWithRetry(komootTourPageUrl(url, tourId));
    return html ? extractKomootTourDetails(html) : null;
  } catch (err) {
    console.warn('Komoot tour details unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Fetches full Garmin course details (with retry on transient network timeout). Never throws. */
export async function fetchGarminCourseDetails(
  courseId: string
): Promise<ExtractedRouteDetails | null> {
  try {
    const html = await fetchTextWithRetry(`https://connect.garmin.com/embed/course/${courseId}`);
    return html ? extractGarminCourseDetails(html) : null;
  } catch (err) {
    console.warn('Garmin course details unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

export { encodeTrackPolyline };

/**
 * True when `resolveTraceRoute` will try to draw this link (Garmin course, Komoot tour, GPX file).
 * No network: the page uses it to reserve the map while the route is still being resolved, and
 * to print no map placeholder for a link that is never drawn (Strava, a web page).
 */
export function canDrawTraceRoute(url: string): boolean {
  if (garminCourseId(url) || komootTourId(url)) return true;
  return !isWebUiLink(url) && isAllowedGpxUrl(url);
}

/** Drawable route behind a calendar trace link, or null (link only). Never throws. */
export async function resolveTraceRoute(url: string): Promise<TraceRoute | null> {
  try {
    const courseId = garminCourseId(url);
    if (courseId) {
      const html = await fetchText(`https://connect.garmin.com/embed/course/${courseId}`);
      return html ? parseGarminCourse(html) : null;
    }
    const tourId = komootTourId(url);
    if (tourId) {
      const html = await fetchText(komootTourPageUrl(url, tourId));
      return html ? parseKomootTour(html) : null;
    }
    if (isWebUiLink(url) || !isAllowedGpxUrl(url)) return null;
    const gpxText = await fetchText(url);
    return gpxText ? gpxRoute(gpxText) : null;
  } catch (err) {
    console.warn('Trace preview unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** GPX of a Garmin course, or null when Garmin's page cannot be read. Never throws. */
export async function fetchGarminCourseGpx(
  courseId: string
): Promise<{ name: string; gpx: string } | null> {
  try {
    const html = await fetchText(`https://connect.garmin.com/embed/course/${courseId}`);
    return html ? garminCourseGpx(html) : null;
  } catch (err) {
    console.warn('Garmin GPX unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** GPX of a Komoot tour link, or null when its page cannot be read. Never throws. */
export async function fetchKomootTourGpx(
  url: string
): Promise<{ name: string; gpx: string } | null> {
  try {
    const tourId = komootTourId(url);
    if (!tourId) return null;
    const html = await fetchText(komootTourPageUrl(url, tourId));
    return html ? komootTourGpx(html) : null;
  } catch (err) {
    console.warn('Komoot GPX unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Adds the resolved route to each trace (null when it cannot be drawn). */
export async function withTraceRoutes<T extends { url: string }>(
  traces: readonly T[]
): Promise<(T & { route: TraceRoute | null })[]> {
  return Promise.all(traces.map(async (t) => ({ ...t, route: await resolveTraceRoute(t.url) })));
}

/** A drawable route with its elevation line: what the cover map and the QG route plate print. */
export interface RouteWithProfile extends TraceRoute {
  /** Sampled `[distanceKm, elevationM]` points; empty when the source has no elevation. */
  profile: [number, number][];
}

/** Samples kept for an elevation line a few hundred pixels wide. */
export const ROUTE_PROFILE_SAMPLES = 96;

/** Route and elevation line from track lines in GeoJSON order (`[lon, lat, ele?]`). */
export function routeWithProfile(
  lines: readonly TrackLine[],
  facts: { name?: string; distanceKm?: number; elevationM?: number } = {}
): RouteWithProfile | null {
  const kept = lines.filter((l) => l.length > 0);
  const latLngs = kept.flat().map((c) => [c[1], c[0]] as [number, number]);
  if (latLngs.length < 2) return null;
  const stats = trackStats(kept);
  const hasElevation = kept.some((l) => l.some((c) => c.length > 2));
  const distanceKm = facts.distanceKm && facts.distanceKm > 0 ? facts.distanceKm : stats.distanceM / 1000;
  const elevationM = facts.elevationM ?? (hasElevation ? Math.round(stats.elevationM) : undefined);
  return {
    name: facts.name,
    distanceKm,
    elevationM,
    polyline: encode(latLngs),
    profile: extractElevationProfile(kept, ROUTE_PROFILE_SAMPLES),
  };
}

/**
 * Like `resolveTraceRoute`, with the elevation line: Garmin course, Komoot tour or GPX file.
 * Null for a link that cannot be drawn (Strava, private tour, page changed). Never throws.
 */
export async function resolveRouteProfile(url: string): Promise<RouteWithProfile | null> {
  try {
    const courseId = garminCourseId(url);
    if (courseId) {
      const html = await fetchText(`https://connect.garmin.com/embed/course/${courseId}`);
      const details = html ? extractGarminCourseDetails(html) : null;
      return details ? routeWithProfile([details.points], details) : null;
    }
    const tourId = komootTourId(url);
    if (tourId) {
      const html = await fetchText(komootTourPageUrl(url, tourId));
      const details = html ? extractKomootTourDetails(html) : null;
      return details && details.points.length >= 2 ? routeWithProfile([details.points], details) : null;
    }
    if (isWebUiLink(url) || !isAllowedGpxUrl(url)) return null;
    const gpxText = await fetchText(url);
    const parsed = gpxText ? parseGpx(gpxText) : null;
    return parsed ? routeWithProfile(parsed.lines, { name: parsed.name }) : null;
  } catch (err) {
    console.warn('Route profile unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}
