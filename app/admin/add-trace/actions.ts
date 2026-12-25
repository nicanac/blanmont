'use server';

import { cookies } from 'next/headers';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { prefillTraceFromLink } from '@/app/lib/trace-link-prefill';
import { getStravaAuthLink } from '@/app/import/strava/actions';
import type { TraceLinkPrefillResult } from '@/app/features/admin/trace-link';
import { isPractising } from '@/app/lib/practice-club/mode';
import { practicePrefill } from '@/app/lib/practice-club/link';
import { getTraces } from '@/app/lib/firebase/traces';
import { findSimilarTraces, type SimilarTrace } from '@/app/features/admin/trace-duplicates';

/** Longest link accepted (Komoot share links with tokens stay far below). */
const MAX_LINK_LENGTH = 2048;

/**
 * Reads a pasted trace link and returns the values that prefill « Ajouter un parcours ».
 * Traces section only (admins and the roles the access matrix grants it). Writes nothing.
 */
export async function prefillTraceFromLinkAction(pasted: unknown): Promise<TraceLinkPrefillResult> {
  await requireSectionAccess('traces');

  if (typeof pasted !== 'string' || !pasted.trim() || pasted.length > MAX_LINK_LENGTH) {
    return { ok: false, reason: 'invalid', error: 'Collez un lien complet, qui commence par https://' };
  }

  if (isPractising()) return { ok: true, prefill: practicePrefill(pasted.trim()) };

  const stravaToken = (await cookies()).get('strava_access_token')?.value;
  const result = await prefillTraceFromLink(pasted, { stravaToken });

  if (!result.ok && result.reason === 'strava-auth') {
    return { ...result, stravaAuthUrl: await getStravaAuthLink() };
  }
  return result;
}

/**
 * Catalogue routes that look like the one being added (same name, or same departure and
 * nearly the same length), shown as a warning before saving. Traces section only; reads
 * the cached catalogue, writes nothing. Bad input answers an empty list.
 */
export async function findSimilarTracesAction(input: unknown): Promise<SimilarTrace[]> {
  await requireSectionAccess('traces');
  if (!input || typeof input !== 'object') return [];
  const { name, distanceKm, start } = input as Record<string, unknown>;
  const cleanName = typeof name === 'string' ? name.slice(0, 200) : undefined;
  const cleanKm = typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : undefined;
  const cleanStart =
    Array.isArray(start) &&
    start.length === 2 &&
    start.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    Math.abs(start[0]) <= 90 &&
    Math.abs(start[1]) <= 180
      ? ([start[0], start[1]] as [number, number])
      : null;
  if (!cleanName && !cleanStart) return [];
  return findSimilarTraces({ name: cleanName, distanceKm: cleanKm, start: cleanStart }, await getTraces());
}
