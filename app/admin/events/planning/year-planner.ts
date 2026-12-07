/**
 * Pure model of /admin/events/planning: the twelve months of one year, each day with its rides,
 * the keyboard moves of the planner grid and the defaults of a new ride. No React, no clock: the
 * page passes « today » (Europe/Brussels) so the server and the tests agree.
 *
 * Dates are plain `YYYY-MM-DD` strings computed in UTC, so the server timezone never shifts a day.
 */
import { MONTH_NAMES } from '@/app/calendrier/calendar-helpers';
import { belgianHolidays } from '@/app/lib/belgian-holidays';
import type { CalendarEvent } from '@/app/types';

/** Columns of the linear planner: 31 days plus up to 6 leading weekdays (a month starting on a Sunday). */
export const PLANNER_COLUMNS = 37;

/** One-letter weekday heads, Monday first (French). */
export const WEEKDAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

/** Groups offered by the quick form, as on the full ride form. */
export const PLANNER_GROUPS = ['Blanmont', 'Gravel', 'VTT', 'Spécial'] as const;

/** Map ink of a ride's group: red road for the club ride, then the other inks of the sheet. */
export type PlannerTone = 'brand' | 'bistre' | 'vert' | 'hydro' | 'ink';

export interface PlannerDay {
  iso: string;
  day: number;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  /** Column in the weekday-aligned linear planner (0-based). */
  column: number;
  isWeekend: boolean;
  isToday: boolean;
  isPast: boolean;
  /** Name of the public holiday on this day (« Lundi de Pâques »), if any. */
  holiday?: string;
  events: CalendarEvent[];
}

/** A public holiday of the year, with what the calendar manager needs to know about it. */
export interface PlannerHoliday {
  iso: string;
  name: string;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  isPast: boolean;
  /** Rides planned that day. */
  rides: number;
}

export interface PlannerMonth {
  /** 0 = January. */
  month0: number;
  label: string;
  /** Leading empty columns: the weekday of the 1st (0 = Monday). */
  offset: number;
  days: PlannerDay[];
  /** Rides in the month. */
  rides: number;
}

export interface PlannerYear {
  year: number;
  months: PlannerMonth[];
  /** Public holidays of the year, in calendar order. */
  holidays: PlannerHoliday[];
  /** Rides in the year. */
  rides: number;
  /** Saturdays and Sundays still to come in the year that hold no ride. */
  openSaturdays: number;
  openSundays: number;
}

/** `YYYY-MM-DD` of a UTC calendar day. */
export function isoOf(year: number, month0: number, day: number): string {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/** Weekday of a day, Monday = 0 … Sunday = 6. */
export function weekdayOf(year: number, month0: number, day: number): number {
  return (new Date(Date.UTC(year, month0, day)).getUTCDay() + 6) % 7;
}

function parse(iso: string): { year: number; month0: number; day: number } {
  return { year: Number(iso.slice(0, 4)), month0: Number(iso.slice(5, 7)) - 1, day: Number(iso.slice(8, 10)) };
}

/** The day `delta` days after `iso` (negative: before). */
export function addDays(iso: string, delta: number): string {
  const { year, month0, day } = parse(iso);
  const d = new Date(Date.UTC(year, month0, day + delta));
  return isoOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** The twelve months of `year` with their rides, ready to draw. */
export function buildPlannerYear(
  events: ReadonlyArray<CalendarEvent>,
  year: number,
  todayIso: string,
): PlannerYear {
  const byDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    if (!event.isoDate?.startsWith(`${year}-`)) continue;
    const list = byDate.get(event.isoDate);
    if (list) list.push(event);
    else byDate.set(event.isoDate, [event]);
  }
  // Earliest departure first, so the cell shows the morning ride.
  for (const list of byDate.values()) list.sort((a, b) => (a.departure || '').localeCompare(b.departure || ''));

  const holidayNames = new Map(belgianHolidays(year).map((h) => [h.iso, h.name]));

  let rides = 0;
  let openSaturdays = 0;
  let openSundays = 0;
  const months: PlannerMonth[] = [];

  for (let month0 = 0; month0 < 12; month0++) {
    const offset = weekdayOf(year, month0, 1);
    const days: PlannerDay[] = [];
    let monthRides = 0;
    for (let day = 1; day <= daysInMonth(year, month0); day++) {
      const iso = isoOf(year, month0, day);
      const weekday = (offset + day - 1) % 7;
      const dayEvents = byDate.get(iso) ?? [];
      const isPast = iso < todayIso;
      monthRides += dayEvents.length;
      if (!isPast && dayEvents.length === 0) {
        if (weekday === 5) openSaturdays++;
        if (weekday === 6) openSundays++;
      }
      days.push({
        iso,
        day,
        weekday,
        column: offset + day - 1,
        isWeekend: weekday >= 5,
        isToday: iso === todayIso,
        isPast,
        holiday: holidayNames.get(iso),
        events: dayEvents,
      });
    }
    rides += monthRides;
    months.push({ month0, label: MONTH_NAMES[month0], offset, days, rides: monthRides });
  }

  const holidays = months.flatMap((m) =>
    m.days
      .filter((d) => d.holiday)
      .map((d) => ({ iso: d.iso, name: d.holiday as string, weekday: d.weekday, isPast: d.isPast, rides: d.events.length })),
  );

  return { year, months, holidays, rides, openSaturdays, openSundays };
}

/** How the grid is drawn: one row per month (desktop) or one 7-column card per month (phone, tablet). */
export type PlannerLayout = 'linear' | 'months';

/**
 * The day the focus moves to for a key of the planner grid, or `null` when the key does not move
 * it (the grid then leaves the key to the browser, which scrolls). Never leaves the year.
 *
 * - ← → : previous / next day.
 * - ↑ ↓ : linear layout: the same column in the month above / below (nearest day of that month);
 *         month cards: the same weekday one week before / after.
 * - Home / End: first / last day of the month. Page ↑ / Page ↓: the same day one month before / after.
 */
export function plannerMove(iso: string, key: string, layout: PlannerLayout): string | null {
  const { year, month0, day } = parse(iso);
  let next: string | null = null;

  switch (key) {
    case 'ArrowLeft':
      next = addDays(iso, -1);
      break;
    case 'ArrowRight':
      next = addDays(iso, 1);
      break;
    case 'ArrowUp':
    case 'ArrowDown': {
      const step = key === 'ArrowUp' ? -1 : 1;
      if (layout === 'months') {
        next = addDays(iso, 7 * step);
        break;
      }
      const target = month0 + step;
      if (target < 0 || target > 11) return null;
      const column = weekdayOf(year, month0, 1) + day - 1;
      const targetDay = column - weekdayOf(year, target, 1) + 1;
      next = isoOf(year, target, Math.min(Math.max(targetDay, 1), daysInMonth(year, target)));
      break;
    }
    case 'Home':
      next = isoOf(year, month0, 1);
      break;
    case 'End':
      next = isoOf(year, month0, daysInMonth(year, month0));
      break;
    case 'PageUp':
    case 'PageDown': {
      const target = month0 + (key === 'PageUp' ? -1 : 1);
      if (target < 0 || target > 11) return null;
      next = isoOf(year, target, Math.min(day, daysInMonth(year, target)));
      break;
    }
    default:
      return null;
  }

  return next.startsWith(`${year}-`) && next !== iso ? next : null;
}

/** Map ink of a group; unknown groups stay in ink. */
export function groupTone(group: string | undefined): PlannerTone {
  switch ((group || 'Blanmont').trim().toLowerCase()) {
    case 'blanmont':
      return 'brand';
    case 'gravel':
      return 'bistre';
    case 'vtt':
      return 'vert';
    case 'spécial':
    case 'special':
      return 'hydro';
    default:
      return 'ink';
  }
}

/** Letter printed in a ride's mark, so the group never rests on colour alone. */
export function groupInitial(group: string | undefined): string {
  const name = (group || 'Blanmont').trim();
  return name ? name.charAt(0).toUpperCase() : 'B';
}

export interface QuickRide {
  isoDate: string;
  departure: string;
  location: string;
  distances: string;
  group: string;
  remarks: string;
  /** Plan B of the ride, e.g. « Sortie VTT/Gravel si pluie ». */
  alternative: string;
}

/**
 * Defaults of a new ride on `iso`: departure, distances and group of the closest ride on the same
 * weekday before it (the club repeats its Saturday and Sunday formats); place, remarks and
 * alternative are the day's own and start empty.
 */
export function suggestRide(iso: string, events: ReadonlyArray<CalendarEvent>): QuickRide {
  const { year, month0, day } = parse(iso);
  const weekday = weekdayOf(year, month0, day);
  let model: CalendarEvent | undefined;
  for (const event of events) {
    if (!event.isoDate || event.isoDate >= iso) continue;
    const p = parse(event.isoDate);
    if (weekdayOf(p.year, p.month0, p.day) !== weekday) continue;
    if (!model || event.isoDate > model.isoDate) model = event;
  }
  return {
    isoDate: iso,
    departure: model?.departure ?? '',
    location: '',
    distances: model?.distances ?? '',
    group: model?.group || 'Blanmont',
    remarks: '',
    alternative: '',
  };
}

/** Quick-form values of an existing ride. */
export function rideToQuick(event: CalendarEvent): QuickRide {
  return {
    isoDate: event.isoDate,
    departure: event.departure ?? '',
    location: event.location ?? '',
    distances: event.distances ?? '',
    group: event.group || 'Blanmont',
    remarks: event.remarks ?? '',
    alternative: event.alternative ?? '',
  };
}

/** « samedi 14 mars 2027 », the accessible and dialog name of a day. */
export function longDayLabel(iso: string): string {
  const { year, month0, day } = parse(iso);
  return new Intl.DateTimeFormat('fr-BE', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month0, day)));
}

/** « lun. 5 avr. », the short label of a day in lists. */
export function shortDayLabel(iso: string): string {
  const { year, month0, day } = parse(iso);
  return new Intl.DateTimeFormat('fr-BE', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(Date.UTC(year, month0, day)),
  );
}
