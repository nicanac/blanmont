import { NextRequest } from 'next/server';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { generateICalendarFeed } from '@/app/lib/calendar-ics';
import { SITE_URL } from '@/app/constants/site';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest) {
  try {
    const events = await getCalendarEvents();
    const icsContent = generateICalendarFeed(events, SITE_URL);

    return new Response(icsContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="calendrier-cc-blanmont.ics"',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Failed to generate iCalendar feed:', error);
    return new Response('Error generating calendar feed', { status: 500 });
  }
}
