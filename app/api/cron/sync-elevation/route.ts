import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';
import { verifyCronRequest } from '@/app/lib/auth/cron';
import { isKomootUrl, isWebPageUrl } from '@/app/lib/gpx-track';

/**
 * Daily cron: fills missing elevation (m D+) and missing/broken cover photoUrl for traces
 * with a Komoot link, persisting results to Firebase RTDB `/traces` so read paths never scrape.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Traces processed per run, to stay inside the function time budget and be polite to Komoot. */
export const ELEVATION_BATCH_SIZE = 20;
const KOMOOT_DELAY_MS = 600;
const KOMOOT_TIMEOUT_MS = 10_000;

interface TraceElevationRecord {
  mapUrl?: string | null;
  elevation?: number | string | null;
  photoUrl?: string | null;
}

export { isKomootUrl };

/** True when the trace has no usable elevation (missing, null, 0 or not a number). */
export function needsElevation(elevation: TraceElevationRecord['elevation']): boolean {
  const n = typeof elevation === 'string' ? Number(elevation) : elevation;
  return typeof n !== 'number' || !Number.isFinite(n) || n <= 0;
}

/** True when the trace has no usable cover picture (missing or mistakenly set to a web page URL). */
export function needsPhoto(photoUrl: TraceElevationRecord['photoUrl']): boolean {
  const raw = typeof photoUrl === 'string' ? photoUrl.trim() : '';
  return !raw || isWebPageUrl(raw);
}

/** Extracts the positive elevation gain from a Komoot tour page, rounded to metres. */
export function extractElevation(html: string): number | null {
  const match =
    html.match(/\\"elevation_up\\":([\d.]+)/) ?? html.match(/"elevation_up":([\d.]+)/);
  if (!match) return null;
  const value = Math.round(parseFloat(match[1]));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Extracts a valid `og:image` URL from a Komoot tour page, rejecting HTML tour links. */
export function extractKomootOgImage(html: string): string | null {
  const match = html.match(/og:image['"]\s*content=['"]([^'"]+)['"]/);
  const candidate = match?.[1]?.trim();
  if (!candidate || isWebPageUrl(candidate)) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? candidate : null;
  } catch {
    return null;
  }
}

async function fetchKomootHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontClubBot/1.0)' },
    signal: AbortSignal.timeout(KOMOOT_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Komoot responded ${response.status}`);
  }
  return response.text();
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
    const traces = (snapshot.val() ?? {}) as Record<string, TraceElevationRecord>;

    const candidates = Object.entries(traces).filter(
      ([, trace]) =>
        isKomootUrl(trace?.mapUrl) &&
        (needsElevation(trace?.elevation) || needsPhoto(trace?.photoUrl))
    );
    const batch = candidates.slice(0, ELEVATION_BATCH_SIZE);

    let updated = 0;
    let failed = 0;
    for (const [id, trace] of batch) {
      try {
        await new Promise((resolve) => setTimeout(resolve, KOMOOT_DELAY_MS));
        const html = await fetchKomootHtml(trace.mapUrl as string);
        const patch: Record<string, unknown> = {};
        if (needsElevation(trace?.elevation)) {
          const elevation = extractElevation(html);
          if (elevation !== null) patch.elevation = elevation;
        }
        if (needsPhoto(trace?.photoUrl)) {
          const photoUrl = extractKomootOgImage(html);
          if (photoUrl) patch.photoUrl = photoUrl;
        }
        if (Object.keys(patch).length === 0) {
          failed++;
          continue;
        }
        patch.updatedAt = new Date().toISOString();
        await db.ref(`traces/${id}`).update(patch);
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
