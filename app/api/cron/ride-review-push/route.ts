import { NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getRideReviewSettings } from '@/app/lib/firebase/ride-review-settings';
import { verifyCronRequest } from '@/app/lib/auth/cron';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { addDaysIso } from '@/app/lib/poll-selection';
import { sendRideReviewPushes, type RideReviewPushOutcome } from '@/app/lib/ride-review-push';

export const dynamic = 'force-dynamic';

/**
 * Daily cron (vercel.json, 17:00 UTC = 18:00 or 19:00 in Brussels): for every ride of yesterday,
 * pushes « Comment était le parcours ? » to the members who rode it and have a trace of it left to
 * review (app/lib/ride-review-push). A Saturday ride is asked about on Sunday evening. Once per ride
 * and member; a day without a ride, or push not configured, does nothing. 500 when a send failed.
 * A phone that is off keeps the push until the evening of the closing weekday set in /admin/settings.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const denied = verifyCronRequest(request);
  if (denied) return denied;

  try {
    const rideDate = addDaysIso(getBrusselsTodayIso(), -1);
    const [allEvents, settings] = await Promise.all([getCalendarEvents(), getRideReviewSettings()]);
    const events = allEvents.filter((event) => event.isoDate === rideDate);
    const db = getAdminDatabase();

    const results: { eventId: string; outcome: RideReviewPushOutcome }[] = [];
    for (const event of events) {
      results.push({
        eventId: event.id,
        outcome: await sendRideReviewPushes(db, event, new Date(), settings.closeWeekday),
      });
    }

    const failed = results.some((r) => r.outcome.failed > 0);
    return NextResponse.json(
      { success: !failed, date: rideDate, results, timestamp: new Date().toISOString() },
      { status: failed ? 500 : 200 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('API Cron ride-review-push failed:', error);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  return GET(request);
}
