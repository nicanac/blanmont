import { unstable_cache } from 'next/cache';
import polylineCodec from '@mapbox/polyline';
import { Trace, TraceCatalogueItem } from '../../types';
import {
  isMockMode,
  getFirebaseDatabase,
  ref,
  get,
  snapshotToArray,
  snapshotToObject,
} from './client';
// Writes go through the Admin SDK on the server: the RTDB rules deny every Web SDK write (#254).
import { saveRecord, updateRecord, deleteRecord } from './rtdbService';
import { deleteFeedbackForTrace } from './feedback';
import { CreateTraceSchema, safeValidate } from '../validation';
import { decimate, encodeTrackPolyline } from '../polyline';
import { isKomootUrl, isWebPageUrl } from '../urlUtils';

// === Cache Revalidation Utilities ===

/**
 * Revalidates the traces cache (both route paths and `unstable_cache` tag).
 */
export const revalidateTracesCache = async () => {
  'use server';
  const cache = await import('next/cache');
  cache.revalidateTag?.('traces', { expire: 0 });
  cache.revalidatePath('/traces');
};

/**
 * Revalidates a specific trace cache and the catalogue listing.
 */
export const revalidateTraceCache = async (traceId: string) => {
  'use server';
  const cache = await import('next/cache');
  cache.revalidateTag?.('traces', { expire: 0 });
  cache.revalidatePath(`/traces/${traceId}`);
  cache.revalidatePath('/traces');
};

// === Helpers ===

async function uploadTraceGpxToStorage(
  traceId: string,
  gpxContent: string
): Promise<string | undefined> {
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucketName || !gpxContent.trim()) return undefined;
  try {
    const { getAdminStorage } = await import('./admin');
    const bucket = getAdminStorage().bucket(bucketName);
    const file = bucket.file(`traces/${traceId}/route.gpx`);
    await file.save(gpxContent, {
      contentType: 'application/gpx+xml; charset=utf-8',
      metadata: { cacheControl: 'public, max-age=86400' },
    });
    await file.makePublic();
    return `https://storage.googleapis.com/${bucketName}/traces/${traceId}/route.gpx`;
  } catch (err) {
    console.warn('Failed to upload GPX to Firebase Storage, keeping inline content:', err);
    return undefined;
  }
}

async function extractGpxMetadata(traceId: string, gpxContent: string): Promise<Record<string, unknown>> {
  const derived: Record<string, unknown> = {};
  try {
    const { parseGpx, trackStats, extractElevationProfile, extractTrackBounds } = await import(
      '../gpx-track'
    );
    const parsed = parseGpx(gpxContent);
    if (parsed && parsed.lines.length > 0) {
      const nonEmpty = parsed.lines.filter((l) => l.length > 0);
      const latLngs = nonEmpty.flat().map((c) => [c[1], c[0]] as [number, number]);
      if (latLngs.length >= 2) {
        derived.polyline = encodeTrackPolyline(latLngs);
      }
      const { distanceM, elevationM } = trackStats(nonEmpty);
      if (distanceM > 0) derived.distance = Math.round((distanceM / 1000) * 10) / 10;
      if (elevationM > 0) derived.elevation = Math.round(elevationM);
      const profile = extractElevationProfile(nonEmpty);
      if (profile.length >= 2) derived.elevationProfile = profile;
      const boundsInfo = extractTrackBounds(nonEmpty);
      if (boundsInfo) {
        derived.startCoords = boundsInfo.startCoords;
        derived.bounds = boundsInfo.bounds;
      }
    }
  } catch (err) {
    console.warn('Could not parse GPX metadata:', err);
  }

  const storageUrl = await uploadTraceGpxToStorage(traceId, gpxContent);
  if (storageUrl) {
    derived.gpxStorageUrl = storageUrl;
  } else {
    derived.gpxContent = gpxContent;
  }
  return derived;
}

export async function getKomootImage(url: string): Promise<string | undefined> {
  if (!isKomootUrl(url)) return undefined;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      next: { revalidate: 86400 },
      // A slow Komoot must not hold the caller: no picture after 4 s.
      signal: AbortSignal.timeout(4000),
    });
    const { readTextCapped } = await import('../gpx-track');
    const html = await readTextCapped(res, 2 * 1024 * 1024);
    if (!html) return undefined;
    const match = html.match(/og:image['"]\s*content=['"]([^'"]+)['"]/);
    const candidate = match?.[1]?.trim();
    if (!candidate || isWebPageUrl(candidate)) return undefined;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    } catch {
      return undefined;
    }
    return candidate;
  } catch {
    return undefined;
  }
}

/**
 * Fetches a single trace by ID (uncached version). Does not scrape external hosts on read.
 */
const getTraceUncached = async (id: string): Promise<Trace | null> => {
  if (isMockMode) {
    return null;
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref(`traces/${id}`).once('value');
    } else {
      const db = getFirebaseDatabase();
      const traceRef = ref(db, `traces/${id}`);
      snapshot = await get(traceRef);
    }

    if (!snapshot.exists()) return null;

    return snapshotToObject<Trace>(snapshot, id);
  } catch (error) {
    console.error('Failed to fetch trace:', error);
    return null;
  }
};

/**
 * Fetches a single trace by ID with caching
 */
export const getTrace = unstable_cache(getTraceUncached, ['trace'], {
  revalidate: 1800,
  tags: ['traces'],
});

/**
 * Fetches all traces from Firebase (uncached version).
 * Does not scrape external hosts on read; enrichment happens in background syncs / admin actions.
 */
const getTracesUncached = async (): Promise<Trace[]> => {
  if (isMockMode) {
    console.warn('Firebase not configured, falling back to mock.');
    return [
      {
        id: '1',
        name: 'Morning Coffee Loop',
        distance: 45,
        elevation: 300,
        surface: 'Road',
        quality: 5,
        description: 'Easy Sunday ride.',
        mapUrl: 'https://google.com',
      },
    ];
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('traces').once('value');
    } else {
      const db = getFirebaseDatabase();
      const tracesRef = ref(db, 'traces');
      snapshot = await get(tracesRef);
    }

    return snapshotToArray<Trace>(snapshot);
  } catch (error) {
    // Rethrown so the cache below never stores a failed read as an empty catalogue (#318).
    console.error('Failed to fetch traces:', error);
    throw error;
  }
};

const getTracesCached = unstable_cache(getTracesUncached, ['traces-list'], {
  revalidate: 1800,
  tags: ['traces'],
});

/**
 * Fetches all traces with caching. A failed read returns [] for this request only:
 * it is not cached, so the next request tries the database again.
 */
export const getTraces = async (): Promise<Trace[]> => {
  try {
    return await getTracesCached();
  } catch {
    return [];
  }
};

function previewGeometry(
  rawPolyline: string | undefined,
  existingStartCoords: [number, number] | undefined,
  maxPoints = 80
): { polyline?: string; startCoords?: [number, number] } {
  if (!rawPolyline) {
    return existingStartCoords ? { startCoords: existingStartCoords } : {};
  }
  try {
    const coords = polylineCodec.decode(rawPolyline) as [number, number][];
    if (coords.length === 0) {
      return existingStartCoords ? { startCoords: existingStartCoords } : {};
    }
    const startCoords = existingStartCoords ?? [coords[0][0], coords[0][1]];
    const preview =
      coords.length <= maxPoints ? rawPolyline : polylineCodec.encode(decimate(coords, maxPoints));
    return { polyline: preview, startCoords };
  } catch {
    return existingStartCoords ? { startCoords: existingStartCoords } : {};
  }
}

/**
 * Projects a full Trace into a slim `TraceCatalogueItem` for `/traces`.
 * Keeps a decimated preview polyline (≤80 pts) and `startCoords` for SVG artwork and map view,
 * while stripping heavy `gpxContent`, `photoPreviews`, and `elevationProfile`.
 */
export function toCatalogueItem(t: Trace): TraceCatalogueItem {
  const {
    gpxContent,
    photoPreviews: _omitPreviews,
    elevationProfile: _omitProfile,
    bounds: _omitBounds,
    photoAlbumUrl: _omitAlbum,
    gpxStorageUrl,
    ratingColor: _omitColor,
    notionId: _omitNotionId,
    polyline: rawPolyline,
    startCoords: existingStartCoords,
    ...rest
  } = t as Trace & { notionId?: unknown };

  const hasGpx = Boolean(gpxStorageUrl || gpxContent || t.gpxUrl || rawPolyline);
  const { polyline, startCoords } = previewGeometry(rawPolyline, existingStartCoords, 50);

  return {
    ...rest,
    ...(polyline ? { polyline } : {}),
    ...(startCoords ? { startCoords } : {}),
    hasGpx,
  };
}

const getTraceCatalogueCached = unstable_cache(
  async (): Promise<TraceCatalogueItem[]> => {
    const traces = await getTracesUncached();
    return traces.map(toCatalogueItem);
  },
  ['traces-catalogue'],
  {
    revalidate: 1800,
    tags: ['traces'],
  }
);

/**
 * The slim catalogue for /traces: omits heavy GPX XML and elevation arrays, and tells an
 * unavailable database apart from an empty catalogue.
 */
export const getTraceCatalogue = async (): Promise<{
  traces: TraceCatalogueItem[];
  failed: boolean;
}> => {
  try {
    const traces = await getTraceCatalogueCached();
    return { traces, failed: false };
  } catch {
    return { traces: [], failed: true };
  }
};

/**
 * Fetches schema info for filtering (select options)
 */
export const getTracesSchema = async () => {
  // Return static options
  return {
    direction: ['Nord', 'Sud', 'Est', 'Ouest', 'Nord-Est', 'Nord-Ouest', 'Sud-Est', 'Sud-Ouest'],
    surface: ['Road', 'Gravel', 'Mixed'],
    start: [],
    rating: ['⭐', '⭐⭐', '⭐⭐⭐', '⭐⭐⭐⭐', '⭐⭐⭐⭐⭐'],
  };
};

/**
 * Creates a new trace in Firebase
 */
export const createTrace = async (traceData: Partial<Trace> & {
  photos?: string[];
  photoUrl?: string;
  photoAlbumUrl?: string;
}) => {
  const validation = safeValidate(CreateTraceSchema.partial(), traceData);

  if (!validation.success) {
    return {
      success: false,
      error: `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`,
    };
  }

  const validData = validation.data;

  if (isMockMode) {
    console.log('Mock create trace:', validData);
    return { success: true, id: 'mock-new-id' };
  }

  try {
    const newId = `trace_${crypto.randomUUID().replace(/-/g, '')}`;

    // Calculate quality from rating stars
    const ratingStr = validData.rating || '';
    const quality = ratingStr.replace(/[^⭐]/g, '').length || 3;

    const traceRecord: Record<string, unknown> = {
      name: validData.name || '',
      distance: validData.distance || 0,
      elevation: validData.elevation || 0,
      surface: validData.surface || 'Road',
      quality: quality,
      rating: ratingStr,
      description: validData.description || '',
      mapUrl: validData.mapUrl || '',
      gpxUrl: validData.gpxUrl || '',
      photoUrl: traceData.photoUrl || '',
      photoAlbumUrl: traceData.photoAlbumUrl || '',
      direction: validData.direction || '',
      start: validData.start || '',
      end: validData.end || '',
      polyline: validData.polyline || '',
      createdAt: new Date().toISOString(),
    };

    // Handle photos array
    if (traceData.photos && traceData.photos.length > 0) {
      traceRecord.photoPreviews = traceData.photos;
    }

    if (validData.mapUrl || validData.gpxUrl || validData.polyline) {
      const { enrichTraceFromSources } = await import('../trace-enrichment');
      const enriched = await enrichTraceFromSources({
        name: validData.name,
        distance: validData.distance,
        elevation: validData.elevation,
        polyline: validData.polyline,
        mapUrl: validData.mapUrl,
        gpxUrl: validData.gpxUrl,
        photoUrl: traceData.photoUrl,
      });
      Object.assign(traceRecord, enriched);
    }

    await saveRecord('traces', newId, traceRecord);
    await revalidateTracesCache();

    return { success: true, id: newId };
  } catch (error) {
    console.error('Failed to create trace:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Updates an existing trace in Firebase (strips undefined values, optionally enriches from GPX).
 */
export const updateTrace = async (
  traceId: string,
  traceData: {
    name?: string;
    distance?: number;
    elevation?: number;
    direction?: string;
    surface?: string;
    surfaceType?: 'route' | 'gravel' | 'vtt' | 'mixte';
    roadCondition?: number | null;
    rating?: string;
    description?: string;
    mapUrl?: string;
    gpxUrl?: string;
    photoUrl?: string;
    start?: string;
    end?: string;
    lastDone?: string;
    status?: string;
    polyline?: string;
    gpxContent?: string;
  }
) => {
  if (isMockMode) {
    console.log('Mock update trace:', { traceId, traceData });
    return { success: true };
  }

  try {
    const { gpxContent, ...scalarFields } = traceData;
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(scalarFields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    updates.updatedAt = new Date().toISOString();

    // Calculate quality from rating if provided
    if (traceData.rating !== undefined) {
      updates.quality = traceData.rating.replace(/[^⭐]/g, '').length || 0;
    }

    if (gpxContent) {
      const derived = await extractGpxMetadata(traceId, gpxContent);
      Object.assign(updates, derived);
    } else if (traceData.mapUrl || traceData.gpxUrl || traceData.polyline || traceData.photoUrl) {
      const { enrichTraceFromSources } = await import('../trace-enrichment');
      const enriched = await enrichTraceFromSources({
        name: traceData.name,
        distance: traceData.distance,
        elevation: traceData.elevation,
        polyline: traceData.polyline,
        mapUrl: traceData.mapUrl,
        gpxUrl: traceData.gpxUrl,
        photoUrl: traceData.photoUrl,
      });
      Object.assign(updates, enriched);
    }

    await updateRecord('traces', traceId, updates);
    await revalidateTraceCache(traceId);

    return { success: true };
  } catch (error) {
    console.error('Failed to update trace:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Deletes a trace from Firebase and cascades cleanup to associated feedback.
 */
export const deleteTrace = async (traceId: string) => {
  if (isMockMode) {
    console.log('Mock delete trace:', traceId);
    return { success: true };
  }

  try {
    await deleteRecord('traces', traceId);
    await deleteFeedbackForTrace(traceId);
    await revalidateTraceCache(traceId);

    return { success: true };
  } catch (error) {
    console.error('Failed to delete trace:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Updates the map preview image for a trace
 */
export const updateTraceMapPreview = async (traceId: string, imageUrl: string) => {
  if (isMockMode) {
    console.log('Mock update map preview:', { traceId, imageUrl });
    return { success: true };
  }

  try {
    await updateRecord('traces', traceId, {
      photoUrl: imageUrl,
      updatedAt: new Date().toISOString(),
    });
    await revalidateTraceCache(traceId);

    return { success: true };
  } catch (error) {
    console.error('Failed to update map preview:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Creates a trace from admin form data
 */
export const createTraceFromAdmin = async (traceData: {
  name: string;
  date: string;
  distance?: number;
  elevation?: number;
  direction?: string;
  start?: string;
  end?: string;
  roadQuality?: string;
  rating?: string;
  status?: string;
  polyline?: string;
}) => {
  if (isMockMode) {
    console.log('Mock admin create trace:', traceData);
    return { success: true, id: 'mock-admin-id' };
  }

  try {
    const newId = `trace_${crypto.randomUUID().replace(/-/g, '')}`;

    const traceRecord = {
      name: traceData.name,
      distance: traceData.distance || 0,
      elevation: traceData.elevation || 0,
      surface: traceData.roadQuality || 'Road',
      quality: traceData.rating ? traceData.rating.replace(/[^⭐]/g, '').length : 3,
      rating: traceData.rating || '',
      description: '',
      mapUrl: '',
      gpxUrl: '',
      photoUrl: '',
      direction: traceData.direction || '',
      start: traceData.start || '',
      end: traceData.end || '',
      polyline: traceData.polyline || '',
      status: traceData.status || 'To Do',
      lastDone: traceData.date,
      createdAt: new Date().toISOString(),
    };

    if (traceData.polyline) {
      const { enrichTraceFromSources } = await import('../trace-enrichment');
      const derived = await enrichTraceFromSources(
        { polyline: traceData.polyline },
        { fetchRemote: false }
      );
      Object.assign(traceRecord, derived);
    }

    await saveRecord('traces', newId, traceRecord);
    await revalidateTracesCache();

    return { success: true, id: newId };
  } catch (error) {
    console.error('Failed to create trace from admin:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Alias for updateTraceMapPreview - for compatibility with Notion API
 */
export const submitMapPreview = async (traceId: string, imageUrl: string): Promise<void> => {
  const result = await updateTraceMapPreview(traceId, imageUrl);
  if (!result.success) {
    throw new Error(result.error || 'Failed to update map preview');
  }
};

/**
 * Creates a trace with complete metadata and optional GPX content
 * Extracts polyline, elevation profile and bounds, and uploads canonical GPX to Storage when configured.
 */
export const createTraceWithGPX = async (
  traceData: {
    name: string;
    date: string;
    distance?: number;
    elevation?: number;
    direction?: string;
    start?: string;
    end?: string;
    komootLink?: string;
    gpxLink?: string;
    photoLink?: string;
    roadQuality?: string;
    surfaceType?: 'route' | 'gravel' | 'vtt' | 'mixte';
    roadCondition?: number;
    rating?: string;
    status?: string;
    note?: string;
    polyline?: string;
  },
  gpxContent?: string
) => {
  if (isMockMode) {
    console.log('Mock create trace with GPX:', traceData);
    return { success: true, id: 'mock-new-id' };
  }

  try {
    const newId = `trace_${crypto.randomUUID().replace(/-/g, '')}`;

    const traceRecord: Record<string, unknown> = {
      name: traceData.name,
      distance: traceData.distance || 0,
      elevation: traceData.elevation || 0,
      surface: traceData.roadQuality || 'Road',
      quality: traceData.rating ? traceData.rating.replace(/[^⭐]/g, '').length : 3,
      rating: traceData.rating || '',
      description: traceData.note || '',
      mapUrl: traceData.komootLink || '',
      gpxUrl: traceData.gpxLink || '',
      photoUrl: traceData.photoLink || '',
      direction: traceData.direction || '',
      start: traceData.start || '',
      end: traceData.end || '',
      polyline: traceData.polyline || '',
      status: traceData.status || 'To Do',
      lastDone: traceData.date,
      createdAt: new Date().toISOString(),
    };

    if (traceData.surfaceType) traceRecord.surfaceType = traceData.surfaceType;
    if (traceData.roadCondition) traceRecord.roadCondition = traceData.roadCondition;

    if (gpxContent) {
      const derived = await extractGpxMetadata(newId, gpxContent);
      // Keep admin-supplied non-zero distance/elevation if explicitly provided
      const { distance: gpxDist, elevation: gpxElev, ...restDerived } = derived;
      Object.assign(traceRecord, restDerived);
      if (!traceData.distance && gpxDist !== undefined) traceRecord.distance = gpxDist;
      if (!traceData.elevation && gpxElev !== undefined) traceRecord.elevation = gpxElev;
    }

    if (
      traceRecord.mapUrl ||
      traceRecord.gpxUrl ||
      traceRecord.polyline ||
      traceRecord.photoUrl
    ) {
      const { enrichTraceFromSources } = await import('../trace-enrichment');
      const enriched = await enrichTraceFromSources({
        name: String(traceRecord.name || ''),
        distance: typeof traceRecord.distance === 'number' ? traceRecord.distance : undefined,
        elevation: typeof traceRecord.elevation === 'number' ? traceRecord.elevation : undefined,
        polyline: typeof traceRecord.polyline === 'string' ? traceRecord.polyline : undefined,
        elevationProfile: traceRecord.elevationProfile as [number, number][] | undefined,
        startCoords: traceRecord.startCoords as [number, number] | undefined,
        bounds: traceRecord.bounds as [[number, number], [number, number]] | undefined,
        mapUrl: typeof traceRecord.mapUrl === 'string' ? traceRecord.mapUrl : undefined,
        gpxUrl: typeof traceRecord.gpxUrl === 'string' ? traceRecord.gpxUrl : undefined,
        photoUrl: typeof traceRecord.photoUrl === 'string' ? traceRecord.photoUrl : undefined,
      });
      Object.assign(traceRecord, enriched);
    }

    await saveRecord('traces', newId, traceRecord);
    await revalidateTracesCache();

    return { success: true, id: newId };
  } catch (error) {
    console.error('Failed to create trace with GPX:', error);
    return { success: false, error: String(error) };
  }
};
