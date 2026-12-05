import type { CalendarEvent } from '../types';
import { MONTH_NAMES } from './calendar-helpers';

/**
 * Data of the season ribbon above the calendar toolbar: the twelve months of a year, one tick
 * per ride. Pure, so the ink of each tick and the words read for each month are tested here.
 */

/**
 * State of one ride on the ribbon, in priority order:
 * - `next`: the next ride of the club (brand ink);
 * - `done`: the ride has started or is over (green);
 * - `rain`: still to ride, with a shortcut planned (`alternative`, the rain plan, #346) (amber);
 * - `planned`: still to ride (hairline).
 */
export type RibbonTickState = 'next' | 'done' | 'rain' | 'planned';

export interface RibbonTick {
  id: string;
  isoDate: string;
  state: RibbonTickState;
}

export interface RibbonMonth {
  /** 0 = January. */
  month: number;
  ticks: RibbonTick[];
  /** Rides in the month. */
  total: number;
  /** Rides already ridden. */
  done: number;
  /** Rides still to ride that have a shortcut planned. */
  rain: number;
  /** The month holds the club's next ride. */
  hasNext: boolean;
}

export interface SeasonRibbonData {
  year: number;
  months: RibbonMonth[];
  total: number;
  done: number;
}

/** State of a ride on the ribbon (see {@link RibbonTickState} for the priority). */
export function rideTickState(
  event: CalendarEvent,
  isDone: (event: CalendarEvent) => boolean,
  nextRideId: string | null
): RibbonTickState {
  if (nextRideId !== null && event.id === nextRideId) return 'next';
  if (isDone(event)) return 'done';
  if (event.alternative && event.alternative.trim()) return 'rain';
  return 'planned';
}

/**
 * The twelve months of `year`, each with one tick per ride in date order. Rides without a
 * readable `YYYY-MM-DD` date are left out.
 */
export function seasonRibbon(
  events: CalendarEvent[],
  year: number,
  isDone: (event: CalendarEvent) => boolean,
  nextRideId: string | null
): SeasonRibbonData {
  const months: RibbonMonth[] = Array.from({ length: 12 }, (_, month) => ({
    month,
    ticks: [],
    total: 0,
    done: 0,
    rain: 0,
    hasNext: false,
  }));

  const inYear = events
    .filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e.isoDate || '') && Number(e.isoDate.slice(0, 4)) === year)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  for (const event of inYear) {
    const m = months[Number(event.isoDate.slice(5, 7)) - 1];
    if (!m) continue;
    const state = rideTickState(event, isDone, nextRideId);
    m.ticks.push({ id: event.id, isoDate: event.isoDate, state });
    m.total++;
    // The next ride may have started already (today, after the departure): it counts as ridden.
    if (state === 'done' || (state === 'next' && isDone(event))) m.done++;
    if (state === 'rain') m.rain++;
    if (state === 'next') m.hasNext = true;
  }

  return {
    year,
    months,
    total: months.reduce((n, m) => n + m.total, 0),
    done: months.reduce((n, m) => n + m.done, 0),
  };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * What a screen reader hears for a month button, e.g.
 * « Mars 2026 : 4 sorties, 2 roulées, 1 avec raccourci, dont la prochaine sortie ».
 */
export function ribbonMonthLabel(m: RibbonMonth, year: number): string {
  const head = `${MONTH_NAMES[m.month]} ${year}`;
  if (m.total === 0) return `${head} : aucune sortie`;
  const parts = [plural(m.total, 'sortie', 'sorties')];
  if (m.done > 0) parts.push(plural(m.done, 'roulée', 'roulées'));
  if (m.rain > 0) parts.push(`${m.rain} avec raccourci`);
  if (m.hasNext) parts.push('dont la prochaine sortie');
  return `${head} : ${parts.join(', ')}`;
}
