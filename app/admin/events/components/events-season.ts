import type { CalendarEvent } from '@/app/types';
import { hasRideTrace } from '@/app/lib/ride-traces';

/**
 * The season month by month on /admin/events: twelve months, one tick per ride, each ride
 * marked by its trace coverage. Pure and client-safe; the page hands it the events it loaded.
 */

/** `linked`: at least one trace; `to-link`: a ride to come without one (« GPX à lier »);
 *  `past`: a past ride without a trace (nothing left to do). */
export type SeasonTickState = 'linked' | 'to-link' | 'past';

export interface SeasonTick {
  id: string;
  isoDate: string;
  day: number;
  location: string;
  state: SeasonTickState;
}

export interface SeasonMonthColumn {
  month: number;
  /** « Janvier »… */
  label: string;
  ticks: SeasonTick[];
  /** Rides to come without a trace. */
  toLink: number;
}

const MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function eventsSeasonMonths(
  events: ReadonlyArray<CalendarEvent>,
  year: number,
  todayIso: string
): SeasonMonthColumn[] {
  const months: SeasonMonthColumn[] = MONTHS.map((label, i) => ({
    month: i + 1,
    label,
    ticks: [],
    toLink: 0,
  }));
  const prefix = `${year}-`;
  const sorted = events
    .filter(
      (e) =>
        typeof e.isoDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(e.isoDate) &&
        e.isoDate.startsWith(prefix)
    )
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.id.localeCompare(b.id));
  for (const e of sorted) {
    const month = Number(e.isoDate.slice(5, 7));
    const column = months[month - 1];
    if (!column) continue;
    const state: SeasonTickState = hasRideTrace(e)
      ? 'linked'
      : e.isoDate >= todayIso
        ? 'to-link'
        : 'past';
    if (state === 'to-link') column.toLink += 1;
    column.ticks.push({
      id: e.id,
      isoDate: e.isoDate,
      day: Number(e.isoDate.slice(8, 10)),
      location: e.location,
      state,
    });
  }
  return months;
}

/** What a tick says to a screen reader, after the day and the place. */
export const SEASON_TICK_TEXT: Record<SeasonTickState, string> = {
  linked: 'trace liée',
  'to-link': 'GPX à lier',
  past: 'passée sans trace',
};
