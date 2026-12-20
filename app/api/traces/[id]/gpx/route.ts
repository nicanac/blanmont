import { NextRequest, NextResponse } from 'next/server';
import { safeFetch } from '@/app/lib/safe-fetch';
import { RecordIdSchema } from '@/app/lib/validation';
import polylineCodec from '@mapbox/polyline';
import { getTrace } from '@/app/lib/firebase';
import { buildGpx, gpxFileName, interpolateElevation } from '@/app/lib/gpx-build';
import { isAllowedGpxUrl, isWebPageUrl, readTextCapped } from '@/app/lib/gpx-track';
import { fetchGarminCourseGpx, fetchKomootTourGpx, garminCourseId, komootTourId } from '@/app/lib/trace-route';

const GPX_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600',
};

async function fetchExternalGpx(url: string): Promise<string | null> {
  const courseId = garminCourseId(url);
  if (courseId) {
    const course = await fetchGarminCourseGpx(courseId);
    return course?.gpx ?? null;
  }

  if (isWebPageUrl(url) || !isAllowedGpxUrl(url)) {
    return null;
  }

  try {
    const res = await safeFetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const text = await readTextCapped(res);
    if (!text || !text.includes('<gpx')) return null;
    return text;
  } catch {
    return null;
  }
}

/**
 * Unified GPX download endpoint for `/traces/[id]` and `/traces` cards.
 * Priority: inline `gpxContent` -> `gpxStorageUrl` / `gpxUrl` (with Garmin course fallback) ->
 * reconstructed GPX from `polyline` (+ interpolated `elevationProfile`).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const trace = await getTrace(id);
    if (!trace) {
      return NextResponse.json({ error: 'Parcours introuvable' }, { status: 404 });
    }

    let gpxBody: string | null = null;

    if (trace.gpxContent && trace.gpxContent.trim()) {
      gpxBody = trace.gpxContent;
    }

    if (!gpxBody) {
      const candidates = [trace.gpxStorageUrl, trace.gpxUrl].filter((u): u is string =>
        Boolean(u?.trim())
      );
      for (const candidateUrl of candidates) {
        gpxBody = await fetchExternalGpx(candidateUrl.trim());
        if (gpxBody) break;
      }
    }

    if (!gpxBody && trace.mapUrl?.trim()) {
      const mapUrl = trace.mapUrl.trim();
      const courseId = garminCourseId(mapUrl);
      if (courseId) {
        gpxBody = (await fetchGarminCourseGpx(courseId))?.gpx ?? null;
      } else if (komootTourId(mapUrl)) {
        gpxBody = (await fetchKomootTourGpx(mapUrl))?.gpx ?? null;
      }
    }

    if (!gpxBody && trace.polyline) {
      const decoded = polylineCodec.decode(trace.polyline) as [number, number][];
      if (decoded.length >= 2) {
        const lonLat: [number, number][] = decoded.map(([lat, lon]) => [lon, lat]);
        const withElevation = interpolateElevation(lonLat, trace.elevationProfile);
        gpxBody = buildGpx(trace.name, withElevation);
      }
    }

    if (!gpxBody) {
      return NextResponse.json({ error: 'Fichier GPX indisponible pour ce parcours' }, { status: 404 });
    }

    return new NextResponse(gpxBody, {
      status: 200,
      headers: {
        ...GPX_CACHE_HEADERS,
        'Content-Type': 'application/gpx+xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${gpxFileName(trace.name)}"`,
      },
    });
  } catch (error) {
    console.error('Failed to serve GPX:', error);
    return NextResponse.json({ error: 'Erreur lors de la génération du GPX' }, { status: 500 });
  }
}
