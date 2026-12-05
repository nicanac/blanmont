import { NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { verifyCronRequest } from '@/app/lib/auth/cron';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { sendEventEndMail, type EventEndMailOutcome } from '@/app/lib/event-end-mail-server';

export const dynamic = 'force-dynamic';

/**
 * Evening cron (vercel.json): for every ride of the day, mails the admins and the road captains the
 * Carré Vert to check (app/lib/event-end-mail). A ride already mailed, or with nobody ticked and no
 * poll answer, is skipped. 503 while SMTP is not configured, so the missing setup shows up as a
 * failing cron instead of a silent no-op; 500 when a send failed.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const denied = verifyCronRequest(request);
  if (denied) return denied;

  try {
    const today = getBrusselsTodayIso();
    const events = (await getCalendarEvents()).filter((event) => event.isoDate === today);
    const db = getAdminDatabase();

    const results: { eventId: string; outcome: EventEndMailOutcome }[] = [];
    // One ride at a time: a day has a handful of rides, and each send claims its marker first.
    for (const event of events) {
      results.push({ eventId: event.id, outcome: await sendEventEndMail(db, event.id, { by: 'cron' }) });
    }

    const notConfigured = results.some((r) => r.outcome.status === 'not-configured');
    const failed = results.some((r) => r.outcome.status === 'failed');
    return NextResponse.json(
      { success: !notConfigured && !failed, date: today, results, timestamp: new Date().toISOString() },
      { status: notConfigured ? 503 : failed ? 500 : 200 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('API Cron event-end-mail failed:', error);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  return GET(request);
}
