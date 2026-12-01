import polylineCodec from '@mapbox/polyline';
import type { Trace } from '@/app/types';
import { computeDirectionFromPolyline, parseDirection } from '@/app/utils/direction';
import {
  extractElevationProfile,
  extractTrackBounds,
  isAllowedGpxUrl,
  isKomootUrl,
  isWebPageUrl,
  parseGpx,
  readTextCapped,
  trackStats,
  type TrackLine,
} from './gpx-track';
import { encodeTrackPolyline } from './polyline';
import {
  fetchGarminCourseDetails,
  fetchKomootTourDetails,
  garminCourseId,
  komootTourId,
} from './trace-route';

export interface TraceEnrichmentInput {
  name?: string;
  distance?: number;
  elevation?: number;
  direction?: string;
  polyline?: string;
  elevationProfile?: [number, number][];
  startCoords?: [number, number];
  bounds?: [[number, number], [number, number]];
  mapUrl?: string;
  gpxUrl?: string;
  photoUrl?: string;
  gpxContent?: string;
}

export interface TraceEnrichmentPatch {
  polyline?: string;
  elevationProfile?: [number, number][];
  startCoords?: [number, number];
  bounds?: [[number, number], [number, number]];
  photoUrl?: string;
  distance?: number;
  elevation?: number;
  direction?: string;
}

const isPlaceholderPhoto = (url: string | null | undefined): boolean => {
  const trimmed = url?.trim();
  if (!trimmed) return true;
  return /static\.garmincdn\.com/i.test(trimmed) || isWebPageUrl(trimmed);
};

function deriveFromLines(
  lines: readonly TrackLine[],
  current: TraceEnrichmentInput
): TraceEnrichmentPatch {
  const patch: TraceEnrichmentPatch = {};
  const nonEmpty = lines.filter((l) => l.length > 0);
  if (nonEmpty.length === 0) return patch;

  const latLngs = nonEmpty.flat().map((c) => [c[1], c[0]] as [number, number]);
  if (!current.polyline?.trim() && latLngs.length >= 2) {
    patch.polyline = encodeTrackPolyline(latLngs);
  }

  const { distanceM, elevationM } = trackStats(nonEmpty);
  if ((!current.distance || current.distance <= 0) && distanceM > 0) {
    patch.distance = Math.round((distanceM / 1000) * 10) / 10;
  }
  if ((!current.elevation || current.elevation <= 0) && elevationM > 0) {
    patch.elevation = Math.round(elevationM);
  }

  if (!Array.isArray(current.elevationProfile) || current.elevationProfile.length < 2) {
    const profile = extractElevationProfile(nonEmpty);
    if (profile.length >= 2) {
      patch.elevationProfile = profile;
    }
  }

  if (!current.startCoords || !current.bounds) {
    const boundsInfo = extractTrackBounds(nonEmpty);
    if (boundsInfo) {
      if (!current.startCoords) patch.startCoords = boundsInfo.startCoords;
      if (!current.bounds) patch.bounds = boundsInfo.bounds;
    }
  }

  return patch;
}

function deriveBoundsFromPolyline(encoded: string): {
  startCoords?: [number, number];
  bounds?: [[number, number], [number, number]];
} {
  try {
    const coords = (polylineCodec.decode(encoded) as [number, number][]).filter(
      ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
    );
    if (coords.length === 0) return {};
    let south = Infinity;
    let north = -Infinity;
    let west = Infinity;
    let east = -Infinity;
    for (const [lat, lon] of coords) {
      if (lat < south) south = lat;
      if (lat > north) north = lat;
      if (lon < west) west = lon;
      if (lon > east) east = lon;
    }
    return {
      startCoords: [Math.round(coords[0][0] * 1e5) / 1e5, Math.round(coords[0][1] * 1e5) / 1e5],
      bounds: [
        [Math.round(south * 1e5) / 1e5, Math.round(west * 1e5) / 1e5],
        [Math.round(north * 1e5) / 1e5, Math.round(east * 1e5) / 1e5],
      ],
    };
  } catch {
    return {};
  }
}

/** True when a trace has missing geometry/elevation/photo that can be filled from local or remote sources. */
export function needsTraceEnrichment(trace: Partial<Trace>): boolean {
  const rawPhoto = trace.photoUrl?.trim() ?? '';
  if (rawPhoto && (/static\.garmincdn\.com/i.test(rawPhoto) || isWebPageUrl(rawPhoto))) {
    return true;
  }

  const missingPolyline = !trace.polyline?.trim();
  const missingProfile = !Array.isArray(trace.elevationProfile) || trace.elevationProfile.length < 2;
  const missingCoords = !trace.startCoords || !trace.bounds;
  const missingElevation = typeof trace.elevation !== 'number' || !Number.isFinite(trace.elevation) || trace.elevation <= 0;
  const missingDirection = !parseDirection(trace.direction);
  const missingKomootPhoto = isKomootUrl(trace.mapUrl) && isPlaceholderPhoto(trace.photoUrl);

  if (
    !missingPolyline &&
    !missingProfile &&
    !missingCoords &&
    !missingElevation &&
    !missingDirection &&
    !missingKomootPhoto
  ) {
    return false;
  }

  if (trace.gpxContent?.trim() || trace.polyline?.trim()) return true;
  if (komootTourId(trace.mapUrl ?? '')) return true;
  if (garminCourseId(trace.mapUrl ?? trace.gpxUrl ?? '')) return true;
  if (trace.gpxUrl && isAllowedGpxUrl(trace.gpxUrl) && !isWebPageUrl(trace.gpxUrl)) return true;

  return false;
}

/**
 * Derives missing route geometry (`polyline`, `elevationProfile`, `startCoords`, `bounds`),
 * stats (`distance`, `elevation`) and cover image (`photoUrl`) from GPX content or external Komoot/Garmin/GPX URLs.
 * Never throws when external providers are private/unreachable.
 */
export async function enrichTraceFromSources(
  input: TraceEnrichmentInput,
  options: { fetchRemote?: boolean } = {}
): Promise<TraceEnrichmentPatch> {
  const patch: TraceEnrichmentPatch = {};
  const working: TraceEnrichmentInput = { ...input };

  // Clear known bad/placeholder photoUrls (HTML tour links or generic Garmin favicon/logo)
  const rawPhoto = input.photoUrl?.trim() ?? '';
  if (rawPhoto && (/static\.garmincdn\.com/i.test(rawPhoto) || isWebPageUrl(rawPhoto))) {
    patch.photoUrl = '';
    working.photoUrl = '';
  }

  // 1. Parse inline GPX XML first when provided
  if (working.gpxContent?.trim()) {
    try {
      const parsed = parseGpx(working.gpxContent);
      if (parsed && parsed.lines.length > 0) {
        const gpxPatch = deriveFromLines(parsed.lines, working);
        Object.assign(patch, gpxPatch);
        Object.assign(working, gpxPatch);
      }
    } catch {
      // Malformed inline GPX falls through gracefully.
    }
  }

  // 2. Fetch missing geometry / elevation profile / cover photo from Komoot, Garmin or public GPX URL
  const needsRemote =
    !working.polyline?.trim() ||
    !Array.isArray(working.elevationProfile) ||
    working.elevationProfile.length < 2 ||
    !working.distance ||
    working.distance <= 0 ||
    !working.elevation ||
    working.elevation <= 0 ||
    (isKomootUrl(working.mapUrl) && isPlaceholderPhoto(working.photoUrl));

  if (options.fetchRemote !== false && needsRemote) {
    const mapUrl = working.mapUrl?.trim() ?? '';
    const gpxUrl = working.gpxUrl?.trim() ?? '';

    const kId = komootTourId(mapUrl);
    const gId = garminCourseId(mapUrl) ?? garminCourseId(gpxUrl);

    if (kId) {
      const details = await fetchKomootTourDetails(mapUrl);
      if (details) {
        if (details.points.length >= 2) {
          const linePatch = deriveFromLines([details.points], working);
          Object.assign(patch, linePatch);
          Object.assign(working, linePatch);
        }
        if ((!working.distance || working.distance <= 0) && details.distanceKm && details.distanceKm > 0) {
          const km = Math.round(details.distanceKm * 10) / 10;
          patch.distance = km;
          working.distance = km;
        }
        if ((!working.elevation || working.elevation <= 0) && details.elevationM && details.elevationM > 0) {
          patch.elevation = Math.round(details.elevationM);
          working.elevation = Math.round(details.elevationM);
        }
        if (isPlaceholderPhoto(working.photoUrl) && details.photoUrl) {
          patch.photoUrl = details.photoUrl;
          working.photoUrl = details.photoUrl;
        }
      }
    } else if (gId) {
      const details = await fetchGarminCourseDetails(gId);
      if (details) {
        if (details.points.length >= 2) {
          const linePatch = deriveFromLines([details.points], working);
          Object.assign(patch, linePatch);
          Object.assign(working, linePatch);
        }
        if ((!working.distance || working.distance <= 0) && details.distanceKm && details.distanceKm > 0) {
          const km = Math.round(details.distanceKm * 10) / 10;
          patch.distance = km;
          working.distance = km;
        }
        if ((!working.elevation || working.elevation <= 0) && details.elevationM && details.elevationM > 0) {
          patch.elevation = Math.round(details.elevationM);
          working.elevation = Math.round(details.elevationM);
        }
      }
    } else if (gpxUrl && isAllowedGpxUrl(gpxUrl) && !isWebPageUrl(gpxUrl)) {
      try {
        const res = await fetch(gpxUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)' },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const gpxText = await readTextCapped(res);
          if (gpxText) {
            const parsed = parseGpx(gpxText);
            if (parsed && parsed.lines.length > 0) {
              const gpxPatch = deriveFromLines(parsed.lines, working);
              Object.assign(patch, gpxPatch);
              Object.assign(working, gpxPatch);
            }
          }
        }
      } catch {
        // Ignore network errors from optional external GPX URL.
      }
    }
  }

  // 3. Always populate startCoords, bounds & direction from any stored or extracted polyline
  if (working.polyline?.trim()) {
    const trimmedPolyline = working.polyline.trim();
    if (!working.startCoords || !working.bounds) {
      const derived = deriveBoundsFromPolyline(trimmedPolyline);
      if (!working.startCoords && derived.startCoords) {
        patch.startCoords = derived.startCoords;
      }
      if (!working.bounds && derived.bounds) {
        patch.bounds = derived.bounds;
      }
    }
    if (!parseDirection(working.direction)) {
      const computedDir = computeDirectionFromPolyline(trimmedPolyline);
      if (computedDir) {
        patch.direction = computedDir.label;
      }
    }
  }

  return patch;
}
