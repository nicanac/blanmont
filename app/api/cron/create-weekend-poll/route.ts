import { NextResponse } from 'next/server';
import { autoCreateUpcomingWeekendPoll } from '@/app/lib/sondage-automation';
import { cronFailure, verifyCronRequest } from '@/app/lib/auth/cron';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const denied = verifyCronRequest(request);
  if (denied) return denied;

  try {
    const result = await autoCreateUpcomingWeekendPoll();
    const timestamp = new Date().toISOString();
    if (!result.success) {
      // The automation's own message (a database or validation error) stays in the server log.
      console.error('[cron] create-weekend-poll failed:', result.error ?? result.message);
      return NextResponse.json({ success: false, error: 'Internal error', timestamp }, { status: 500 });
    }
    return NextResponse.json({ ...result, timestamp }, { status: 200 });
  } catch (error) {
    return cronFailure('create-weekend-poll', error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  return GET(request);
}
