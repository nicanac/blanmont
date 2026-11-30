import { NextRequest, NextResponse } from 'next/server';
import { getTrace, updateTrace, deleteTrace } from '@/app/lib/firebase';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { PatchTraceApiSchema, safeValidate } from '@/app/lib/validation';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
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
    const body = await request.json();

    const validation = safeValidate(PatchTraceApiSchema, body);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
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
