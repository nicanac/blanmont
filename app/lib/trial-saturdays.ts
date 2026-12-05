/**
 * The next Saturdays a newcomer can pick for a first trial ride on /rejoindre: the date, the
 * seasonal departure of that very Saturday, the club ride planned that day (if any), the wind
 * forecast and how many riders already announced themselves in the open weekend poll.
 * Public data only: a count of riders, never who they are. Pure: the loader gives the inputs.
 */
import type { CalendarEvent } from '@/app/types';
import { weekendSchedule, weekendTimes } from './weekendSchedule';

export interface TrialSaturday {
  /** YYYY-MM-DD. */
  iso: string;
  /** "sam. 12 déc." */
  label: string;
  /** Peloton departure that Saturday ("8h30", "13h00"), from the season of that date. */
  departure: string;
  /** Meeting time a quarter of an hour before, when the departure is a clock time. */
  meeting: string | null;
  /** The club ride planned that day, as the public calendar prints it. */
  ride: { location: string; distances: string } | null;
  /** Wind at the departure, when the forecast reaches that day. */
  wind: { cardinal: string; kmh: number } | null;
  /** Riders announced for that Saturday in the open weekend poll, when it covers that day. */
  riders: number | null;
}

const DAY_MS = 86_400_000;
const utc = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** The `count` Saturdays strictly after `todayIso` (a request made on a Saturday aims at the next one). */
export function nextSaturdays(todayIso: string, count = 3): string[] {
  const today = utc(todayIso);
  if (Number.isNaN(today)) return [];
  const weekday = new Date(today).getUTCDay(); // 0 = Sunday … 6 = Saturday
  const first = today + (((6 - weekday + 7) % 7) || 7) * DAY_MS;
  return Array.from({ length: count }, (_, i) => isoOf(first + i * 7 * DAY_MS));
}

const LABEL = new Intl.DateTimeFormat('fr-BE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export function saturdayLabel(iso: string): string {
  return LABEL.format(new Date(utc(iso)));
}

export function trialSaturdays(
  dates: ReadonlyArray<string>,
  input: {
    events?: ReadonlyArray<Pick<CalendarEvent, 'isoDate' | 'location' | 'distances' | 'departure'>>;
    wind?: Readonly<Record<string, { cardinal: string; kmh: number } | null>>;
    poll?: { weekendIsoDate: string; saturdayRiders: number } | null;
  } = {}
): TrialSaturday[] {
  return dates.map((iso) => {
    const event = input.events?.find((e) => e.isoDate === iso) ?? null;
    // Midday of that Saturday decides summer or winter time; the ride's own departure wins in summer.
    const times = weekendTimes(weekendSchedule(new Date(`${iso}T12:00:00Z`), event?.departure));
    return {
      iso,
      label: saturdayLabel(iso),
      departure: times.saturdayDeparture,
      meeting: times.saturdayMeeting,
      ride: event?.location ? { location: event.location, distances: event.distances ?? '' } : null,
      wind: input.wind?.[iso] ?? null,
      riders: input.poll && input.poll.weekendIsoDate === iso ? input.poll.saturdayRiders : null,
    };
  });
}
