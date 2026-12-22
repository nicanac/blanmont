'use server';

import { safeFetch } from '@/app/lib/safe-fetch';
import { createTrace } from '../../lib/firebase';
import { requireAdminSession } from '../../lib/auth/session';
import { requireSectionAccess } from '../../lib/auth/admin-access';
import { isAllowedGpxUrl, readTextCapped } from '../../lib/gpx-track';
import { encodeTrackPolyline } from '../../lib/polyline';
import { fetchGarminCourseDetails, garminCourseId } from '../../lib/trace-route';
import {
    FetchGarminActivitySchema,
    FetchKomootTourSchema,
    ImportGpxTraceSchema,
    safeValidate,
} from '../../lib/validation';

export type ImportGpxTraceResult =
    | { success: true; traceId: string }
    | { success: false; error: string };

/**
 * Saves a trace imported from a GPX file or a Garmin/Komoot link into Firebase `/traces` (#254).
 * Admin only. Needs no Strava connection: the page parsed the file and the admin reviewed it.
 */
export async function importGpxTraceAction(input: unknown): Promise<ImportGpxTraceResult> {
    await requireAdminSession();

    const validation = safeValidate(ImportGpxTraceSchema, input);
    if (!validation.success) {
        return { success: false, error: validation.errors.map((e) => e.message).join(' ') };
    }

    const trace = validation.data;
    const result = await createTrace({
        name: trace.name,
        distance: trace.distance,
        elevation: trace.elevation,
        direction: trace.direction,
        surface: trace.surface,
        rating: trace.rating,
        description: trace.description || '',
        polyline: trace.polyline || undefined,
        elevationProfile: trace.elevationProfile,
        keyPoints: trace.keyPoints,
        mapUrl: trace.mapUrl || undefined,
    });

    if (!result.success || !result.id) {
        // createTrace logs the cause; the UI gets a fixed French message.
        return { success: false, error: 'Le parcours n’a pas pu être enregistré. Réessayez.' };
    }

    return { success: true, traceId: result.id };
}

/**
 * Fetches a public Garmin Connect course (`/course/<id>`) with full polyline, distance and climb.
 */
export async function fetchGarminCourseAction(urlInput: string) {
    await requireSectionAccess('traces');
    const courseId = garminCourseId(urlInput.trim());
    if (!courseId) {
        return {
            error: 'Lien Garmin Connect invalide. Partagez un lien de parcours (/course/…), ou importez le fichier .gpx.',
        };
    }

    const details = await fetchGarminCourseDetails(courseId);
    if (!details || details.points.length < 2) {
        return {
            error: 'Garmin Connect n’a pas renvoyé ce parcours. Vérifiez qu’il est visible par « Tout le monde », ou importez le fichier .gpx.',
        };
    }

    const latLngs = details.points.map((p) => [p[1], p[0]] as [number, number]);
    return {
        course: {
            id: courseId,
            name: details.name || `Parcours Garmin ${courseId}`,
            distanceM: typeof details.distanceKm === 'number' ? Math.round(details.distanceKm * 1000) : 0,
            elevationM: details.elevationM ?? 0,
            polyline: encodeTrackPolyline(latLngs),
            description: details.description,
        },
    };
}

export async function fetchGarminActivityAction(urlInput: string) {
    await requireSectionAccess('traces');
    const validation = safeValidate(FetchGarminActivitySchema, { url: urlInput });
    
    if (!validation.success) {
        return { error: validation.errors.map(e => e.message).join(', ') };
    }

    try {
        const match = validation.data.url.match(/\/activity\/(\d+)/);
        if (!match) {
            return { error: 'Invalid Garmin URL. Expected format: .../activity/12345678' };
        }
        const activityId = match[1];

        const pageRes = await safeFetch(validation.data.url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            signal: AbortSignal.timeout(8_000),
        });

        if (pageRes.url && !isAllowedGpxUrl(pageRes.url)) {
            return { error: 'URL de redirection non autorisée.' };
        }

        if (!pageRes.ok) {
            return { error: `Could not reach Garmin (Status ${pageRes.status}). Activity might be private.` };
        }

        const html = await readTextCapped(pageRes, 2 * 1024 * 1024);
        if (html === null) {
            return { error: 'Garmin response too large.' };
        }
        
        // Attempt to find basic metadata (Title, etc.)
        // This is highly specific to Garmin's current DOM implementation
        const titleMatch = html.match(/<title>(.*?)<\/title>/);
        const name = titleMatch ? titleMatch[1].replace(' | Garmin Connect', '') : `Garmin Activity ${activityId}`;

        // If we can't get the GPX, we can't get the map/stats accurately without complex scraping.
        // For MVP, if we can't get the GPX, we should probably tell the user.
        
        // Let's return what we found, but signal that GPX is missing.
        return {
            activity: {
                id: activityId,
                name: name,
                // We don't have these unless we can parse them from HTML
                distance: 0,
                elevation: 0,
                // We definitely don't have the map polyline from just the HTML usually
                hasGpx: false
            }
        };

    } catch (e) {
        console.error('Garmin Fetch Error:', e);
        return { error: 'Failed to process Garmin URL.' };
    }
}

/**
 * Komoot tour link: Komoot serves no GPX without a login, so only the title is read from the
 * public page. The admin completes distance and elevation in the preview; the link is kept as mapUrl.
 */
export async function fetchKomootTourAction(urlInput: string) {
    await requireSectionAccess('traces');
    const validation = safeValidate(FetchKomootTourSchema, { url: urlInput });
    if (!validation.success) {
        return { error: validation.errors.map((e) => e.message).join(', ') };
    }

    const tourId = validation.data.url.match(/\/tour\/(\d+)/)?.[1] ?? '';

    try {
        const pageRes = await safeFetch(validation.data.url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' },
            signal: AbortSignal.timeout(8_000),
        });
        if (pageRes.url && !isAllowedGpxUrl(pageRes.url)) {
            return { error: 'URL de redirection non autorisée.' };
        }
        if (!pageRes.ok) {
            return { error: `Could not reach Komoot (Status ${pageRes.status}). The tour might be private.` };
        }

        const html = await readTextCapped(pageRes, 2 * 1024 * 1024);
        if (html === null) {
            return { error: 'Komoot response too large.' };
        }
        const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.split('|')[0]?.trim();

        return {
            activity: {
                id: tourId,
                name: title || `Komoot Tour ${tourId}`,
                distance: 0,
                elevation: 0,
                hasGpx: false,
            },
        };
    } catch (e) {
        console.error('Komoot Fetch Error:', e);
        return { error: 'Failed to process Komoot URL.' };
    }
}
