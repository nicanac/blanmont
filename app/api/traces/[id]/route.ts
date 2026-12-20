import { NextRequest, NextResponse } from 'next/server';
import { getTrace, updateTrace, deleteTrace } from '@/app/lib/firebase';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { PatchTraceApiSchema, RecordIdSchema, safeValidate } from '@/app/lib/validation';
import { resolveShortTraceLink } from '@/app/lib/trace-link-probe';
import { classifyTraceLink, type TraceLinkContext } from '@/app/lib/trace-link-validation';

async function validatePatchedLink(
  rawUrl: string | undefined,
  context: TraceLinkContext,
  getHasTrackData: () => Promise<boolean>
): Promise<string | null> {
  const url = rawUrl?.trim();
  if (!url) return null;
  const resolveUrl = async (): Promise<string> => {
    const initial = classifyTraceLink(url, { context, hasTrackData: false });
    if (initial?.code === 'short-link') {
      return (await resolveShortTraceLink(url)) ?? url;
    }
    return url;
  };
  const target = await resolveUrl();
  const initialCheck = classifyTraceLink(target, { context, hasTrackData: false });
  if (!initialCheck) return null;
  if (initialCheck.severity === 'error' && initialCheck.code === 'strava-activity' && context === 'map') {
    const hasTrackData = await getHasTrackData();
    const recheck = classifyTraceLink(target, { context, hasTrackData });
    return recheck?.severity === 'error' ? recheck.message : null;
  }
  return initialCheck.severity === 'error' ? initialCheck.message : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    if (!RecordIdSchema.safeParse(resolvedParams.id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const trace = await getTrace(resolvedParams.id);

    if (!trace) {
      return NextResponse.json({ error: 'Trace not found' }, { status: 404 });
    }

    const includeGpx = request.nextUrl.searchParams.get('includeGpx') === '1';
    if (!includeGpx && 'gpxContent' in trace) {
      const { gpxContent: _omitGpx, ...safeTrace } = trace;
      return NextResponse.json(safeTrace);
    }

    return NextResponse.json(trace);
  } catch (error) {
    console.error('Failed to fetch trace:', error);
    return NextResponse.json({ error: 'Failed to fetch trace' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCheck = await verifySectionRequest(request, 'traces');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const resolvedParams = await params;
    if (!RecordIdSchema.safeParse(resolvedParams.id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const body = await request.json();

    const validation = safeValidate(PatchTraceApiSchema, body);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
    }

    let cachedHasTrackData: boolean | null = null;
    const getHasTrackData = async (): Promise<boolean> => {
      if (cachedHasTrackData !== null) return cachedHasTrackData;
      if (validation.data.gpxContent?.trim() || validation.data.polyline?.trim()) {
        cachedHasTrackData = true;
        return true;
      }
      const existing = await getTrace(resolvedParams.id);
      cachedHasTrackData = Boolean(
        existing?.gpxContent?.trim() || existing?.gpxStorageUrl?.trim() || existing?.polyline?.trim()
      );
      return cachedHasTrackData;
    };

    const gpxError = await validatePatchedLink(validation.data.gpxUrl, 'gpx', getHasTrackData);
    if (gpxError) {
      return NextResponse.json({ error: gpxError }, { status: 400 });
    }
    const mapError = await validatePatchedLink(validation.data.mapUrl, 'map', getHasTrackData);
    if (mapError) {
      return NextResponse.json({ error: mapError }, { status: 400 });
    }

    const result = await updateTrace(resolvedParams.id, validation.data);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update trace:', error);
    return NextResponse.json({ error: 'Failed to update trace' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await verifySectionRequest(request, 'traces');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const resolvedParams = await params;
    if (!RecordIdSchema.safeParse(resolvedParams.id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const result = await deleteTrace(resolvedParams.id);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete trace:', error);
    return NextResponse.json({ error: 'Failed to delete trace' }, { status: 500 });
  }
}
