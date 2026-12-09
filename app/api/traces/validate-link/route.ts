import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { allowedAdminSections } from '@/app/lib/auth/admin-access';
import { getSessionUserFromRequest, isSessionAdmin } from '@/app/lib/auth/session';
import { probeTraceLink } from '@/app/lib/trace-link-probe';
import { safeValidate } from '@/app/lib/validation';

const ValidateLinkBodySchema = z.object({
  url: z.string().trim().min(1, 'URL requise').max(2048, 'URL trop longue'),
  context: z.enum(['event', 'gpx', 'map']).optional(),
  hasTrackData: z.boolean().optional(),
});

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

/**
 * Live trace-link validation endpoint for back-office forms (`events` and `traces` sections).
 * Lives outside `/api/admin/*` because both `events` officers and `traces` officers invoke it.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getSessionUserFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: 'Non authentifié. Veuillez vous connecter.' },
      { status: 401, headers: PRIVATE_HEADERS }
    );
  }

  if (!isSessionAdmin(session)) {
    const sections = await allowedAdminSections(session);
    if (!sections.includes('events') && !sections.includes('traces')) {
      return NextResponse.json(
        { error: 'Accès refusé. Droits administrateur requis.' },
        { status: 403, headers: PRIVATE_HEADERS }
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Corps JSON invalide' },
      { status: 400, headers: PRIVATE_HEADERS }
    );
  }

  const validation = safeValidate(ValidateLinkBodySchema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.errors[0]?.message ?? 'Requête invalide' },
      { status: 400, headers: PRIVATE_HEADERS }
    );
  }

  const result = await probeTraceLink(validation.data.url, {
    context: validation.data.context,
    hasTrackData: validation.data.hasTrackData,
  });

  return NextResponse.json(result, { headers: PRIVATE_HEADERS });
}
