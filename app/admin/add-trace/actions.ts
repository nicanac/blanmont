'use server';

import { cookies } from 'next/headers';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { prefillTraceFromLink } from '@/app/lib/trace-link-prefill';
import { getStravaAuthLink } from '@/app/import/strava/actions';
import type { TraceLinkPrefillResult } from '@/app/features/admin/trace-link';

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

  const stravaToken = (await cookies()).get('strava_access_token')?.value;
  const result = await prefillTraceFromLink(pasted, { stravaToken });

  if (!result.ok && result.reason === 'strava-auth') {
    return { ...result, stravaAuthUrl: await getStravaAuthLink() };
  }
  return result;
}
