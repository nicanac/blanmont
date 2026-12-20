/**
 * Server side of the link-first « Ajouter un parcours » page: reads one pasted link and returns
 * every form value the source gives (name, distance, climb, direction, start and end villages,
 * terrain, photo, track as GPX). The admin then reviews and adjusts before saving.
 *
 * Sources, reusing the trace resolvers of `trace-route.ts`:
 * - Garmin Connect course (what the club uses): the public course embed.
 * - Komoot tour: the tour page (public, or shared with its `share_token`).
 * - Strava activity: the Strava API, with the club's Strava connection (cookie).
 * - Any other https link that serves a GPX file.
 * Start and end places come from OpenStreetMap Nominatim; when it does not answer they stay empty.
 */
import polylineCodec from '@mapbox/polyline';
import { SITE_URL } from '@/app/constants/site';
import { suggestTraceName } from '@/app/features/import/traceName';
import {
  extractFirstUrl,
  type TraceLinkPrefill,
  type TraceLinkPrefillResult,
  type TraceLinkSource,
  type TraceSurfaceType,
} from '@/app/features/admin/trace-link';
import { computeDirectionFromCoords, DIRECTION_EN_BY_CODE } from '@/app/utils/direction';
import { buildGpx } from './gpx-build';
import { isAllowedGpxUrl, parseGpx, readTextCapped, trackStats } from './gpx-track';
import { encodeTrackPolyline } from './polyline';
import { getStravaActivity } from './strava';
import {
  fetchGarminCourseDetails,
  fetchKomootTourDetails,
  garminCourseId,
  komootTourId,
} from './trace-route';
import { resolveShortTraceLink } from './trace-link-probe';
import { classifyTraceLink } from './trace-link-validation';
import { isWebUiLink } from './urlUtils';

const FETCH_TIMEOUT_MS = 10_000;
const GEOCODE_TIMEOUT_MS = 4_000;
/** A GPX read from a link is kept as is up to this size (the add-trace API takes 5 MB). */
const MAX_KEPT_GPX_CHARS = 4 * 1024 * 1024;
/** Start and end closer than this are one place: a loop. */
const LOOP_RADIUS_KM = 1;

const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
/** Nominatim asks every client to name itself. */
const GEOCODE_HEADERS = { 'User-Agent': `CC-Saint-Martin-Blanmont/1.0 (+${SITE_URL})` };
const FETCH_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)' };

/** Route read from a source, before it becomes form values. Points are GeoJSON `[lon, lat, ele?]`. */
interface SourceRoute {
  name?: string;
  distanceKm?: number;
  elevationM?: number;
  points: number[][];
  photoUrl?: string;
  surfaceType?: TraceSurfaceType;
  description?: string;
  date?: string;
  /** GPX text to save; when absent one is built from the points. */
  gpxText?: string;
  /** false: the source only gives a simplified line (Strava summary), not a track worth saving. */
  keepGpx?: boolean;
}

const fail = (
  reason: Exclude<TraceLinkPrefillResult, { ok: true }>['reason'],
  error: string
): TraceLinkPrefillResult => ({ ok: false, reason, error });

const round1 = (value: number): number => Math.round(value * 10) / 10;

function haversineKm([lon1, lat1]: number[], [lon2, lat2]: number[]): number {
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Village or town at a point, from OpenStreetMap (zoom 14 = village level: « Blanmont », not the
 * merged municipality). Coordinates are rounded to ~100 m. Never throws: undefined when unknown.
 */
export async function placeNameAt(lat: number, lon: number): Promise<string | undefined> {
  const query = new URLSearchParams({
    format: 'jsonv2',
    zoom: '14',
    'accept-language': 'fr',
    lat: lat.toFixed(3),
    lon: lon.toFixed(3),
  });
  try {
    const res = await fetch(`${NOMINATIM_REVERSE}?${query}`, {
      headers: GEOCODE_HEADERS,
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { name?: unknown; address?: Record<string, unknown> };
    const address = data.address ?? {};
    const candidates = [
      address.village,
      address.town,
      address.city,
      address.hamlet,
      address.suburb,
      address.municipality,
      data.name,
    ];
    const found = candidates.find((v): v is string => typeof v === 'string' && v.trim() !== '');
    return found?.trim();
  } catch {
    return undefined;
  }
}

/** Start and end places; a loop asks once. Sequential: Nominatim allows one request a second. */
async function startAndEnd(points: number[][]): Promise<{ start?: string; end?: string }> {
  const first = points[0];
  const last = points[points.length - 1];
  const start = await placeNameAt(first[1], first[0]);
  if (haversineKm(first, last) <= LOOP_RADIUS_KM) return { start, end: start };
  const end = await placeNameAt(last[1], last[0]);
  return { start, end };
}

/** Form values of a route read from `url`. */
async function toPrefill(source: TraceLinkSource, url: string, route: SourceRoute): Promise<TraceLinkPrefill> {
  const points = route.points;
  const stats = trackStats([points]);
  const hasElevation = points.some((p) => p.length > 2);

  const distanceKm =
    route.distanceKm && route.distanceKm > 0
      ? round1(route.distanceKm)
      : stats.distanceM > 0
        ? round1(stats.distanceM / 1000)
        : undefined;
  const elevationM =
    route.elevationM !== undefined && route.elevationM >= 0
      ? Math.round(route.elevationM)
      : hasElevation
        ? Math.round(stats.elevationM)
        : undefined;

  const latLngs = points.map((p) => [p[1], p[0]] as [number, number]);
  const heading = computeDirectionFromCoords(latLngs);
  const direction = heading ? DIRECTION_EN_BY_CODE[heading.code] : undefined;

  const sourceName = route.name?.trim() || undefined;
  const name = suggestTraceName(sourceName, { distanceKm: distanceKm ?? 0, direction });

  const keepGpx = route.keepGpx !== false;
  const gpxContent = keepGpx
    ? route.gpxText && route.gpxText.length <= MAX_KEPT_GPX_CHARS
      ? route.gpxText
      : buildGpx(name, points)
    : undefined;

  const { start, end } = await startAndEnd(points);

  const prefill: TraceLinkPrefill = {
    source,
    url,
    name,
    polyline: encodeTrackPolyline(latLngs),
  };
  if (sourceName && sourceName !== name) prefill.sourceName = sourceName;
  if (distanceKm !== undefined) prefill.distanceKm = distanceKm;
  if (elevationM !== undefined) prefill.elevationM = elevationM;
  if (direction) prefill.direction = direction;
  if (start) prefill.start = start;
  if (end) prefill.end = end;
  if (route.date) prefill.date = route.date;
  if (route.surfaceType) prefill.surfaceType = route.surfaceType;
  if (route.description) prefill.note = route.description;
  if (route.photoUrl) prefill.photoLink = route.photoUrl;
  if (source === 'gpx') prefill.gpxLink = url;
  if (gpxContent) prefill.gpxContent = gpxContent;
  return prefill;
}

const STRAVA_SURFACE: Record<string, TraceSurfaceType> = {
  Ride: 'route',
  EBikeRide: 'route',
  GravelRide: 'gravel',
  MountainBikeRide: 'vtt',
  EMountainBikeRide: 'vtt',
};

async function fromStrava(url: string, activityId: string, token: string | undefined): Promise<TraceLinkPrefillResult> {
  if (!token) {
    return fail(
      'strava-auth',
      'Strava ne donne une activité qu’au compte du club connecté. Connectez Strava, puis revenez sur cette page.'
    );
  }
  let activity: Awaited<ReturnType<typeof getStravaActivity>> & {
    sport_type?: unknown;
    start_date_local?: unknown;
  };
  try {
    activity = await getStravaActivity(activityId, token);
  } catch {
    return fail(
      'unreadable',
      'Strava n’a pas renvoyé cette activité. Elle doit être publique ou appartenir au compte du club.'
    );
  }
  const encoded = activity.map?.polyline || activity.map?.summary_polyline || '';
  const latLngs = encoded ? (polylineCodec.decode(encoded) as [number, number][]) : [];
  if (latLngs.length < 2) {
    return fail('unreadable', 'Cette activité Strava n’a pas de tracé (activité en salle ou GPS coupé).');
  }
  const rawDate =
    typeof activity.start_date_local === 'string' ? activity.start_date_local : activity.start_date;
  const date = typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : undefined;
  const prefill = await toPrefill('strava', url, {
    name: activity.name,
    distanceKm: activity.distance > 0 ? activity.distance / 1000 : undefined,
    elevationM: Number.isFinite(activity.total_elevation_gain) ? activity.total_elevation_gain : undefined,
    points: latLngs.map(([lat, lon]) => [lon, lat]),
    surfaceType: typeof activity.sport_type === 'string' ? STRAVA_SURFACE[activity.sport_type] : undefined,
    description: activity.description?.trim() || undefined,
    photoUrl: activity.photos?.primary?.urls?.['600'] || undefined,
    date,
    // A Strava activity gives a line, not the recorded file: the polyline is saved, no GPX.
    keepGpx: false,
  });
  return { ok: true, prefill };
}

async function fromGpxUrl(url: string): Promise<TraceLinkPrefillResult> {
  const unreadable = fail(
    'unsupported',
    'Ce lien ne mène pas à un parcours lisible. Collez un lien Garmin Connect, Komoot, Strava ou un lien direct vers un fichier .gpx.'
  );
  try {
    const res = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return unreadable;
    const text = await readTextCapped(res);
    if (!text) return fail('unreadable', 'Ce fichier GPX dépasse 10 Mo. Importez-le depuis votre ordinateur.');
    const parsed = parseGpx(text);
    const points = parsed?.lines.flat() ?? [];
    if (points.length < 2) return unreadable;
    return { ok: true, prefill: await toPrefill('gpx', url, { name: parsed?.name, points, gpxText: text }) };
  } catch {
    return unreadable;
  }
}

/**
 * Every form value one link gives, or why it gives none. Never throws.
 * `stravaToken`: the club's Strava access token (cookie), needed for Strava activities only.
 */
export async function prefillTraceFromLink(
  pasted: string,
  { stravaToken }: { stravaToken?: string } = {}
): Promise<TraceLinkPrefillResult> {
  const initialUrl = extractFirstUrl(pasted.trim());
  if (!initialUrl) return fail('invalid', 'Collez un lien complet, qui commence par https://');

  let parsed: URL;
  try {
    parsed = new URL(initialUrl);
  } catch {
    return fail('invalid', 'Collez un lien complet, qui commence par https://');
  }
  if (parsed.protocol !== 'https:') {
    return fail('invalid', 'Ce lien n’est pas sécurisé (http). Collez la version https:// du lien.');
  }

  let url = initialUrl;
  if (parsed.hostname.toLowerCase() === 'strava.app.link') {
    const resolved = await resolveShortTraceLink(url);
    if (!resolved) {
      return fail(
        'unreadable',
        'Impossible de résoudre ce lien raccourci Strava. Ouvrez-le dans votre navigateur puis collez l’adresse complète.'
      );
    }
    url = resolved;
    parsed = new URL(url);
  }

  const courseId = garminCourseId(url);
  if (courseId) {
    const details = await fetchGarminCourseDetails(courseId);
    if (!details || details.points.length < 2) {
      return fail(
        'unreadable',
        'Garmin Connect n’a pas renvoyé ce parcours. Vérifiez qu’il est visible par « Tout le monde », ou importez son fichier GPX.'
      );
    }
    return { ok: true, prefill: await toPrefill('garmin', url, details) };
  }
  if (parsed.hostname === 'connect.garmin.com' && /\/activity\/\d+/.test(parsed.pathname)) {
    return fail(
      'garmin-activity',
      'Garmin Connect ne partage pas le tracé d’une activité. Collez le lien du parcours (menu Entraînement › Parcours), ou importez le fichier GPX de l’activité.'
    );
  }

  if (komootTourId(url)) {
    const details = await fetchKomootTourDetails(url);
    if (!details || details.points.length < 2) {
      return fail(
        'unreadable',
        'Komoot ne montre pas ce tour sans connexion. Utilisez le lien du bouton « Partager » de Komoot (il contient share_token), ou importez le fichier GPX.'
      );
    }
    return { ok: true, prefill: await toPrefill('komoot', url, details) };
  }

  const stravaActivity = /(^|\.)strava\.com$/i.test(parsed.hostname)
    ? parsed.pathname.match(/^\/activities\/(\d+)/)?.[1]
    : undefined;
  if (stravaActivity) return fromStrava(url, stravaActivity, stravaToken);

  const linkCheck = classifyTraceLink(url, { context: 'event' });
  if (linkCheck?.code === 'strava-route') {
    return fail('strava-route', linkCheck.message);
  }
  if (
    linkCheck?.severity === 'error' &&
    linkCheck.code !== 'strava-activity' &&
    linkCheck.code !== 'garmin-activity'
  ) {
    return fail('blocked-link', linkCheck.message);
  }

  if (isWebUiLink(url) || !isAllowedGpxUrl(url)) {
    return fail(
      'unsupported',
      'Ce lien n’est pas lu automatiquement. Collez un lien Garmin Connect, Komoot, Strava ou un lien direct vers un fichier .gpx.'
    );
  }
  return fromGpxUrl(url);
}
