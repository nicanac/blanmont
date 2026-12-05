import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getActiveWeekendPoll, getPollResponses } from '@/app/lib/firebase/polls';
import { tallySlots } from '@/app/lib/poll-slots';
import { getRideWeather } from '@/app/lib/weather';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { nextSaturdays, trialSaturdays, type TrialSaturday } from '@/app/lib/trial-saturdays';

/**
 * Server loader for the slot buttons of /rejoindre: the next three Saturdays with the club's
 * calendar, the wind forecast (Open-Meteo reaches 14 days ahead) and the riders count of the
 * open weekend poll. Every source is optional: a failed read leaves its field empty, so the
 * page always renders with at least the dates and departures.
 */
export async function loadTrialSaturdays(now: Date = new Date()): Promise<TrialSaturday[]> {
  const dates = nextSaturdays(getBrusselsTodayIso(now));
  const [events, poll] = await Promise.all([
    getCalendarEvents().catch(() => []),
    getActiveWeekendPoll().catch(() => null),
  ]);
  const base = trialSaturdays(dates, { events });

  const [responses, forecasts] = await Promise.all([
    poll && dates.includes(poll.weekendIsoDate) ? getPollResponses(poll.id).catch(() => []) : Promise.resolve([]),
    Promise.all(base.map((s) => getRideWeather(s.iso, s.departure).catch(() => null))),
  ]);

  const wind: Record<string, { cardinal: string; kmh: number } | null> = {};
  base.forEach((s, i) => {
    const f = forecasts[i];
    wind[s.iso] = f?.isAvailable ? { cardinal: f.windCardinal, kmh: Math.round(f.windSpeed) } : null;
  });

  return trialSaturdays(dates, {
    events,
    wind,
    poll: poll && dates.includes(poll.weekendIsoDate)
      ? { weekendIsoDate: poll.weekendIsoDate, saturdayRiders: tallySlots(responses).saturday }
      : null,
  });
}
