'use server';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { RecordIdSchema } from '@/app/lib/validation';
import { SITE_URL, SITE_HOST } from '../../constants/site';
import { getStravaActivity, getStravaActivityPhotos } from '../../lib/strava';
import { createTrace, deleteTrace } from '../../lib/firebase';
import {
  FetchStravaActivitySchema,
  ImportStravaTraceSchema,
  safeValidate,
} from '../../lib/validation';
import { requireAdminSession } from '@/app/lib/auth/session';

export async function getStravaAuthLink() {
  await requireAdminSession();

  const state = crypto.randomBytes(24).toString('hex');
  const cookieStore = await cookies();
  cookieStore.set('strava_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth/strava/callback',
    maxAge: 600,
  });

  const { headers } = await import('next/headers');
  const headersList = await headers();
  const host = headersList.get('host') || '';
  const isLocalHost = /^localhost(?::\d+)?$|^127\.0\.0\.1(?::\d+)?$/i.test(host);
  const baseOrigin =
    process.env.NODE_ENV === 'production'
      ? host === SITE_HOST
        ? `https://${SITE_HOST}`
        : SITE_URL
      : isLocalHost
        ? `http://${host}`
        : 'http://localhost:3000';
  const redirectUri = `${baseOrigin}/api/auth/strava/callback`;

  const { getStravaAuthUrl } = await import('../../lib/strava');
  return getStravaAuthUrl(redirectUri, state);
}

export async function fetchStravaActivityAction(url: string) {
  // Reading an activity only serves the admin import: same guard as importStravaTraceAction.
  await requireAdminSession();
  const validation = safeValidate(FetchStravaActivitySchema, { url });

  if (!validation.success) {
    return { error: validation.errors.map((e) => e.message).join(', ') };
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get('strava_access_token')?.value;

  if (!accessToken) {
    return { error: 'Not authenticated with Strava' };
  }

  // Extract ID
  const match = validation.data.url.match(/\/activities\/(\d+)/);
  if (!match) return { error: 'Invalid Strava URL' };
  const id = match[1];

  try {
    const activity = await getStravaActivity(id, accessToken);
    return { success: true, activity };
  } catch (e) {
    console.error(e);
    return { error: 'Failed to fetch activity. Ensure it is yours or public.' };
  }
}

// Converts a Strava activity into a trace in Firebase `/traces` (summary polyline + photos).

export async function importStravaTraceAction(
  activity: unknown,
  overrides?: { name?: string; direction?: string; surface?: string; rating?: string }
) {
  await requireAdminSession();
  const validation = safeValidate(ImportStravaTraceSchema, { activity, overrides });

  if (!validation.success) {
    return { error: validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ') };
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get('strava_access_token')?.value;
  if (!accessToken) return { error: 'No authentication token' };

  const { activity: validatedActivity, overrides: validatedOverrides } = validation.data;

  // Fetch Photos
  let photoUrls: string[] = [];
  try {
    const photos = await getStravaActivityPhotos(String(validatedActivity.id), accessToken);
    photoUrls = photos
      .map((p) => p.urls['2048'] || p.urls['1024'] || p.urls['600'])
      .filter(Boolean);
  } catch (e) {
    console.warn('Failed to fetch photos', e);
  }

  // Create Trace in database
  const result = await createTrace({
    name: validatedOverrides?.name || validatedActivity.name,
    distance: validatedActivity.distance / 1000,
    elevation: validatedActivity.total_elevation_gain,
    mapUrl: validatedActivity.mapUrl || `https://www.strava.com/activities/${validatedActivity.id}`,
    description:
      validatedActivity.description ||
      `Imported from Strava. Distance: ${(validatedActivity.distance / 1000).toFixed(1)}km`,
    direction: validatedOverrides?.direction,
    surface: validatedOverrides?.surface,
    rating: validatedOverrides?.rating,
    photos: photoUrls,
    polyline: validatedActivity.map?.summary_polyline,
  });

  if (!result.success) {
    return { error: result.error || 'Trace creation failed' };
  }

  return { success: true, message: 'Trace created successfully!', traceId: result.id };
}

export async function deleteTraceAction(traceId: string) {
  await requireAdminSession();
  if (!RecordIdSchema.safeParse(traceId).success) {
    return { error: 'Invalid trace ID' };
  }

  const result = await deleteTrace(traceId);
  if (!result.success) {
    return { error: result.error };
  }
  return { success: true };
}
