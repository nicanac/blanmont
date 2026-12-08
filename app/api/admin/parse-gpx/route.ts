
import { NextRequest, NextResponse } from 'next/server';
import { ParseGpxApiSchema, safeValidate } from '@/app/lib/validation';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import {
  extractElevationProfile,
  extractTrackBounds,
  isAllowedGpxUrl,
  isWebPageUrl,
  parseGpx,
  readTextCapped,
  trackStats,
} from '@/app/lib/gpx-track';
import { encodeTrackPolyline } from '@/app/lib/polyline';
import { computeDirectionFromCoords } from '@/app/utils/direction';

export async function POST(req: NextRequest) {
  const authCheck = await verifySectionRequest(req, 'traces');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const body = await req.json();

    const validation = safeValidate(ParseGpxApiSchema, body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
    }

    const { url } = validation.data;

    if (!isAllowedGpxUrl(url) || isWebPageUrl(url)) {
      return NextResponse.json(
        { error: 'URL GPX non autorisée ou page HTML non prise en charge' },
        { status: 400 }
      );
    }

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.url && !isAllowedGpxUrl(res.url)) {
      return NextResponse.json({ error: 'Redirection non autorisée.' }, { status: 400 });
    }

    if (!res.ok) {
      return NextResponse.json({ error: `Failed to fetch GPX: ${res.status}` }, { status: res.status });
    }

    const gpxText = await readTextCapped(res);
    if (!gpxText) {
      return NextResponse.json({ error: 'GPX payload too large' }, { status: 413 });
    }

    const parsed = parseGpx(gpxText);
    if (!parsed || parsed.lines.length === 0) {
      return NextResponse.json({ error: 'Invalid GPX XML' }, { status: 400 });
    }

    const nonEmpty = parsed.lines.filter((l) => l.length > 0);
    const { distanceM, elevationM } = trackStats(nonEmpty);
    const latLngs = nonEmpty.flat().map((c) => [c[1], c[0]] as [number, number]);
    const polyline = latLngs.length >= 2 ? encodeTrackPolyline(latLngs) : undefined;
    const elevationProfile = extractElevationProfile(nonEmpty);
    const boundsInfo = extractTrackBounds(nonEmpty);
    const direction = computeDirectionFromCoords(latLngs)?.label;

    const geoJson = {
      type: 'FeatureCollection' as const,
      features: nonEmpty.map((coordinates) => ({
        type: 'Feature' as const,
        properties: parsed.name ? { name: parsed.name } : {},
        geometry: {
          type: 'LineString' as const,
          coordinates,
        },
      })),
    };

    return NextResponse.json({
      distance: (distanceM / 1000).toFixed(1),
      elevation: Math.round(elevationM),
      direction,
      polyline,
      elevationProfile,
      startCoords: boundsInfo?.startCoords,
      bounds: boundsInfo?.bounds,
      geoJson,
    });
  } catch (error: unknown) {
    console.error('GPX parse error:', error);
    return NextResponse.json(
      { error: 'Erreur lors de l’analyse du fichier GPX.' },
      { status: 500 }
    );
  }
}
