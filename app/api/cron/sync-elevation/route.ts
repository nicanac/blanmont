import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';
import { verifyCronRequest } from '@/app/lib/auth/cron';
import { isKomootUrl, isWebPageUrl } from '@/app/lib/gpx-track';
import { extractKomootOgImage } from '@/app/lib/trace-route';
import { enrichTraceFromSources, needsTraceEnrichment } from '@/app/lib/trace-enrichment';
import type { Trace } from '@/app/types';

/**
 * Daily cron: heals missing geometry (`polyline`, `elevationProfile`, `startCoords`, `bounds`),
 * elevation (m D+) and cover `photoUrl` for traces with Komoot, Garmin or GPX links, persisting
 * everything in Firebase RTDB `/traces` so read paths render consistently without runtime scraping.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Traces processed per run, to stay inside the function time budget and be polite to Komoot/Garmin. */
export const ELEVATION_BATCH_SIZE = 20;
const REMOTE_DELAY_MS = 600;

export { isKomootUrl, extractKomootOgImage };

/** True when the trace has no usable elevation (missing, null, 0 or not a number). */
export function needsElevation(elevation: number | string | null | undefined): boolean {
  const n = typeof elevation === 'string' ? Number(elevation) : elevation;
  return typeof n !== 'number' || !Number.isFinite(n) || n <= 0;
}

/** True when the trace has no usable cover picture (missing or mistakenly set to a web page URL). */
export function needsPhoto(photoUrl: string | null | undefined): boolean {
  const raw = typeof photoUrl === 'string' ? photoUrl.trim() : '';
  return !raw || isWebPageUrl(raw) || /static\.garmincdn\.com/i.test(raw);
}

/** Extracts the positive elevation gain from a Komoot tour page, rounded to metres. */
export function extractElevation(html: string): number | null {
  const match =
    html.match(/\\"elevation_up\\":([\d.]+)/) ?? html.match(/"elevation_up":([\d.]+)/);
  if (!match) return null;
  const value = Math.round(parseFloat(match[1]));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function GET(request: Request): Promise<NextResponse> {
  const denied = verifyCronRequest(request);
  if (denied) return denied;

  if (!isAdminConfigured()) {
    return NextResponse.json({ error: 'Firebase Admin is not configured' }, { status: 500 });
  }

  try {
    const db = getAdminDatabase();
    const snapshot = await db.ref('traces').once('value');
    const traces = (snapshot.val() ?? {}) as Record<string, Partial<Trace>>;

    const candidates = Object.entries(traces).filter(([, trace]) =>
      Boolean(trace && needsTraceEnrichment(trace))
    );
    const batch = candidates.slice(0, ELEVATION_BATCH_SIZE);

    let updated = 0;
    let failed = 0;
    for (const [id, trace] of batch) {
      try {
        await new Promise((resolve) => setTimeout(resolve, REMOTE_DELAY_MS));
        const patch = await enrichTraceFromSources({
          name: trace.name,
          distance: typeof trace.distance === 'number' ? trace.distance : undefined,
          elevation: typeof trace.elevation === 'number' ? trace.elevation : undefined,
          polyline: trace.polyline,
          elevationProfile: trace.elevationProfile,
          startCoords: trace.startCoords,
          bounds: trace.bounds,
          mapUrl: trace.mapUrl,
          gpxUrl: trace.gpxUrl,
          photoUrl: trace.photoUrl,
          gpxContent: trace.gpxContent,
        });
        if (Object.keys(patch).length === 0) {
          failed++;
          continue;
        }
        await db.ref(`traces/${id}`).update({
          ...patch,
          updatedAt: new Date().toISOString(),
        });
        updated++;
      } catch (error) {
        console.error(`[sync-elevation] trace ${id} failed:`, error);
        failed++;
      }
    }

    if (updated > 0) {
      revalidateTag('traces', { expire: 0 });
      revalidatePath('/traces');
    }

    return NextResponse.json({
      success: true,
      total: Object.keys(traces).length,
      missing: candidates.length,
      processed: batch.length,
      updated,
      failed,
      remaining: candidates.length - updated,
    });
  } catch (error: unknown) {
    console.error('[sync-elevation] cron failed:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
