import { NextResponse } from 'next/server';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { cronFailure, verifyCronRequest } from '@/app/lib/auth/cron';
import { addDaysIso } from '@/app/lib/poll-selection';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { sendEventEndMail, type EventEndMailOutcome } from '@/app/lib/event-end-mail-server';

export const dynamic = 'force-dynamic';

/**
 * Evening cron (VPS crontab): for every ride of the day, mails the admins and the road captains the
 * Carré Vert to check (app/lib/event-end-mail). A ride already mailed, or with nobody ticked and no
 * poll answer, is skipped. Yesterday's rides are looked at again: one whose e-mail no service could
 * send (limit reached, outage) leaves today. 503 while SMTP is not configured, so the missing setup shows up as a
 * failing cron instead of a silent no-op; 500 when a send failed.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const denied = verifyCronRequest(request);
  if (denied) return denied;

  try {
    const today = getBrusselsTodayIso();
    const days = new Set([today, addDaysIso(today, -1)]);
    const events = (await getCalendarEvents()).filter((event) => days.has(event.isoDate));
    const db = getAdminDatabase();

    const results: { eventId: string; outcome: EventEndMailOutcome }[] = [];
    // One ride at a time: a day has a handful of rides, and each send claims its marker first.
    for (const event of events) {
      results.push({ eventId: event.id, outcome: await sendEventEndMail(db, event.id, { by: 'cron' }) });
    }

    const notConfigured = results.some((r) => r.outcome.status === 'not-configured');
    const failed = results.some((r) => r.outcome.status === 'failed');
    // A failed send keeps its provider message in the server log (event-end-mail-server), not in the answer.
    const publicResults = results.map(({ eventId, outcome }) => ({
      eventId,
      outcome: outcome.status === 'failed' ? { status: 'failed' as const } : outcome,
    }));
    return NextResponse.json(
      { success: !notConfigured && !failed, date: today, results: publicResults, timestamp: new Date().toISOString() },
      { status: notConfigured ? 503 : failed ? 500 : 200 }
    );
  } catch (error) {
    return cronFailure('event-end-mail', error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  return GET(request);
}
