import { NextRequest, NextResponse } from 'next/server';
import { RecordIdSchema } from '@/app/lib/validation';
import { getTrace } from '@/app/lib/firebase';
import { practicePolyline } from '@/app/lib/brevet/loops';
import { renderTraceMapImage } from '@/app/lib/trace-map-image';

export const runtime = 'nodejs';

/**
 * Generates and caches a 3:2 WebP static map image for any trace that has a polyline.
 * Acts as a live fallback when a trace has no persisted cover image or its external URL fails.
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
    // The invented routes of « Le Brevet » are drawn like the others (docs/brevet.md).
    const polyline = practicePolyline(id) ?? (await getTrace(id))?.polyline;
    if (!polyline?.trim()) {
      return NextResponse.json({ error: 'Map image unavailable' }, { status: 404 });
    }

    const rendered = await renderTraceMapImage(polyline);
    if (!rendered || rendered.tilesLoaded === 0) {
      return new NextResponse('Map tiles temporarily unavailable', {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return new NextResponse(new Uint8Array(rendered.buffer), {
      status: 200,
      headers: {
        'Content-Type': rendered.contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
      },
    });
  } catch (error) {
    console.error('Failed to render trace map image:', error);
    return new NextResponse('Map render error', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
