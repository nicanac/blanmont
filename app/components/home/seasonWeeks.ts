/**
 * The season as 52 (or 53) weeks: one cell per week of the year, Monday first, telling whether
 * the club rode that week, rides it next, or has a ride planned later. Pure: the page gives today.
 */
import type { CalendarEvent } from '@/app/types';

export type SeasonWeekState = 'none' | 'done' | 'next' | 'planned';

export interface SeasonWeek {
  /** Monday of the week (YYYY-MM-DD, may fall in the previous year for week 0). */
  monday: string;
  state: SeasonWeekState;
  /** Club rides that week. */
  rides: number;
  /** 0-based month of the first day of the week inside the year: where the month labels go. */
  month: number;
  /** The current week. */
  current: boolean;
}

const DAY_MS = 86_400_000;
const utc = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** Monday on or before 1 January of `year` (UTC dates). */
function firstMonday(year: number): number {
  const jan1 = Date.UTC(year, 0, 1);
  const weekday = (new Date(jan1).getUTCDay() + 6) % 7; // 0 = Monday
  return jan1 - weekday * DAY_MS;
}

export function seasonWeeks(
  events: ReadonlyArray<Pick<CalendarEvent, 'isoDate'>>,
  year: number,
  todayIso: string
): SeasonWeek[] {
  const start = firstMonday(year);
  const end = Date.UTC(year, 11, 31);
  const count = Math.floor((end - start) / (7 * DAY_MS)) + 1;
  const weekOf = (iso: string): number => Math.floor((utc(iso) - start) / (7 * DAY_MS));

  const rideDays = new Map<number, string[]>();
  for (const e of events) {
    if (!e.isoDate?.startsWith(String(year))) continue;
    const w = weekOf(e.isoDate);
    rideDays.set(w, [...(rideDays.get(w) ?? []), e.isoDate]);
  }
  const today = utc(todayIso);
  const currentWeek = Number.isNaN(today) ? -1 : weekOf(todayIso);
  // The week of the first ride on or after today.
  const upcoming = [...rideDays.entries()]
    .filter(([, days]) => days.some((d) => d >= todayIso))
    .map(([w]) => w)
    .sort((a, b) => a - b)[0];

  return Array.from({ length: count }, (_, w) => {
    const monday = start + w * 7 * DAY_MS;
    const firstDayInYear = Math.max(monday, Date.UTC(year, 0, 1));
    const days = rideDays.get(w) ?? [];
    let state: SeasonWeekState = 'none';
    if (days.length > 0) {
      if (w === upcoming) state = 'next';
      else if (days.every((d) => d < todayIso)) state = 'done';
      else state = 'planned';
    }
    return {
      monday: isoOf(monday),
      state,
      rides: days.length,
      month: new Date(firstDayInYear).getUTCMonth(),
      current: w === currentWeek,
    };
  });
}
