import { NextRequest, NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { revalidateCalendarPages } from '@/app/lib/revalidate-calendar';
import { resolveEventTraceId } from '@/app/lib/event-trace';
import {
  linkRideToCatalog,
  resolveRideTraces,
  validateManualRideTraceUrl,
} from '@/app/lib/event-trace-catalog';
import { rideTraceFields } from '@/app/lib/ride-traces';
import { RecordIdSchema, rideDayError } from '@/app/lib/validation';
import type { CalendarEvent } from '@/app/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'events');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const db = getAdminDatabase();
    const snapshot = await db.ref(`calendar-events/${id}`).once('value');

    if (!snapshot.exists()) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    return NextResponse.json({ id, ...snapshot.val() });
  } catch (error) {
    console.error('Error fetching event:', error);
    return NextResponse.json({ error: 'Failed to fetch event' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'events');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const data = await request.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
    }
    const fields: Record<string, unknown> = { ...data };
    // A ride's label and other traces are written from `traces` only (validated links).
    delete fields.traces;
    delete fields.traceLabel;
    delete fields.extraTraces;
    const db = getAdminDatabase();
    // `update` on a missing record would create a half-empty ride.
    const current = (await db.ref(`calendar-events/${id}`).once('value')).val() as Partial<CalendarEvent> | null;
    if (!current) return NextResponse.json({ error: 'Cette sortie n’existe plus.' }, { status: 404 });
    // An unusual time stored before this check does not block an edit of the rest.
    const dayError = rideDayError({
      isoDate: fields.isoDate,
      departure: fields.departure === current.departure ? undefined : fields.departure,
    });
    if (dayError) return NextResponse.json({ error: dayError }, { status: 400 });

    if ('traces' in data) {
      // The whole list of the ride's traces, one per group or distance: the first is the main
      // one (`gpxUrl`, `traceId`, `traceLabel`), the others `extraTraces` (null removes them).
      const ride = { ...current, ...fields } as Partial<CalendarEvent>;
      const resolved = await resolveRideTraces(data.traces, ride);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      Object.assign(fields, rideTraceFields(resolved.traces));
    } else if ('traceId' in data) {
      // Link to a catalog trace (its link becomes gpxUrl) or unlink (#255).
      const resolved = await resolveEventTraceId(data.traceId);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
      }
      Object.assign(fields, resolved.fields);
    } else if ('gpxUrl' in data) {
      // A link typed by hand replaces the catalog trace the ride followed.
      fields.traceId = null;
    }

    if (!('traces' in data) && !fields.traceId && typeof fields.gpxUrl === 'string' && fields.gpxUrl.trim()) {
      const linkError = await validateManualRideTraceUrl(fields.gpxUrl);
      if (linkError) {
        return NextResponse.json({ error: linkError }, { status: 400 });
      }
      // A link typed by hand joins the club catalogue and the ride follows that trace (#263).
      const linked = await linkRideToCatalog({ ...current, ...fields });
      if (linked) Object.assign(fields, { traceId: linked.traceId, gpxUrl: linked.gpxUrl });
    }

    await db.ref(`calendar-events/${id}`).update({
      ...fields,
      updatedAt: new Date().toISOString(),
    });
    revalidateCalendarPages();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating event:', error);
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'events');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const db = getAdminDatabase();

    await db.ref(`calendar-events/${id}`).remove();
    revalidateCalendarPages();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting event:', error);
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 });
  }
}
