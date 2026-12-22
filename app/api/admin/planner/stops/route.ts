import { NextRequest, NextResponse } from 'next/server';
import polylineCodec from '@mapbox/polyline';
import { z } from 'zod';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import type { LatLon } from '@/app/features/planner/lib/geo';
import { fetchStops } from '@/app/features/planner/lib/stops';

const StopsRequestSchema = z.object({ polyline: z.string().min(4).max(600_000) });

/**
 * POST /api/admin/planner/stops: water, food and cafés along the planned line (OpenStreetMap).
 * A route handler and not a server action: Next runs a page's actions one after the other, and a
 * slow map server must not hold the route calculation. Traces section only; writes nothing.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifySectionRequest(request, 'traces');
  if (!auth.authorized) return auth.response;

  const parsed = StopsRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Demande invalide.' }, { status: 400 });

  let points: LatLon[];
  try {
    points = (polylineCodec.decode(parsed.data.polyline) as LatLon[]).filter(
      ([lat, lon]) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    );
  } catch {
    points = [];
  }
  if (points.length < 2) return NextResponse.json({ error: 'Ce tracé ne se lit pas.' }, { status: 400 });

  try {
    return NextResponse.json({ stops: await fetchStops(points) });
  } catch (e) {
    console.warn('Planner stops: no Overpass server answered', e);
    return NextResponse.json({ error: 'OpenStreetMap ne répond pas pour le moment.' }, { status: 503 });
  }
}
