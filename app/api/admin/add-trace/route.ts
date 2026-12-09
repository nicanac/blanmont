import { NextRequest, NextResponse } from 'next/server';
import { createTraceWithGPX } from '@/app/lib/firebase/traces';
import { AddTraceApiSchema, safeValidate } from '@/app/lib/validation';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { resolveShortTraceLink } from '@/app/lib/trace-link-probe';
import { classifyTraceLink, type TraceLinkContext } from '@/app/lib/trace-link-validation';

async function validateSubmittedLink(
  rawUrl: string | undefined,
  context: TraceLinkContext,
  hasTrackData: boolean
): Promise<string | null> {
  const url = rawUrl?.trim();
  if (!url) return null;
  const check = classifyTraceLink(url, { context, hasTrackData });
  if (!check) return null;
  if (check.severity === 'error') return check.message;
  if (check.code === 'short-link') {
    const resolved = await resolveShortTraceLink(url);
    if (resolved) {
      const resolvedCheck = classifyTraceLink(resolved, { context, hasTrackData });
      if (resolvedCheck?.severity === 'error') return resolvedCheck.message;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const authCheck = await verifySectionRequest(req, 'traces');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const body = await req.json();

    const validation = safeValidate(AddTraceApiSchema, body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
    }

    const {
      name,
      date,
      distance,
      elevation,
      direction,
      start,
      end,
      komootLink,
      gpxLink,
      photoLink,
      roadQuality,
      surfaceType,
      roadCondition,
      rating,
      status,
      note,
      polyline,
      gpxContent,
    } = validation.data;

    const hasTrackData = Boolean(gpxContent?.trim() || polyline?.trim());
    const mapError = await validateSubmittedLink(komootLink, 'map', hasTrackData);
    if (mapError) {
      return NextResponse.json({ error: mapError, details: [{ field: 'komootLink', message: mapError }] }, { status: 400 });
    }
    const gpxError = await validateSubmittedLink(gpxLink, 'gpx', hasTrackData);
    if (gpxError) {
      return NextResponse.json({ error: gpxError, details: [{ field: 'gpxLink', message: gpxError }] }, { status: 400 });
    }

    const result = await createTraceWithGPX(
      {
        name,
        date,
        distance,
        elevation,
        direction,
        start,
        end,
        komootLink,
        gpxLink,
        photoLink,
        roadQuality,
        surfaceType,
        roadCondition,
        rating,
        status,
        note,
        polyline,
      },
      gpxContent
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to create trace' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, id: result.id });
  } catch (error: unknown) {
    console.error('Error creating trace:', error);
    return NextResponse.json({ error: 'Erreur lors de la création du parcours.' }, { status: 500 });
  }
}
