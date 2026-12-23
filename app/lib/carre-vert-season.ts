import type { CalendarEvent } from '@/app/types';
import { calculateMemberCarres, getPossibleCarresCount, parseDateInfo } from './carreVert';

/**
 * The Carré Vert season as a member × ride grid (/admin/carre-vert): one column per ride of the
 * year, one row per member, each cell present / absent / future, and each member's Carré Vert
 * count against the year's maximum. Pure and client-safe: the page hands it the events, the
 * members and the attendance it already loaded.
 *
 * The count follows the Carré Vert rule of `calculateMemberCarres`: a weekend counts once
 * (Saturday and Sunday together), each weekday ride counts once. The maximum is the same rule
 * applied to every ride of the year (`getPossibleCarresCount`).
 */

export type SeasonCellState = 'present' | 'absent' | 'future';

export interface SeasonRide {
  id: string;
  isoDate: string;
  location: string;
  /** Day of the month (1–31). */
  day: number;
  /** Month (1–12). */
  month: number;
  weekend: boolean;
  /** After the club's today (Brussels). */
  future: boolean;
}

export interface SeasonMonth {
  month: number;
  /** « janv. », « févr. »… */
  label: string;
  /** Number of rides (columns) in the month. */
  span: number;
}

export interface SeasonRow {
  id: string;
  name: string;
  group: string;
  cells: SeasonCellState[];
  /** Carré Vert points of the year (weekend once, weekdays each). */
  carres: number;
  /** Rides attended (physical dates). */
  rides: number;
}

export interface SeasonGrid {
  year: number;
  rides: SeasonRide[];
  months: SeasonMonth[];
  rows: SeasonRow[];
  /** Carré Vert points the whole year offers. */
  max: number;
  /** Points offered by the rides up to today. */
  maxToDate: number;
}

export interface SeasonMember {
  id: string;
  name: string;
  group: string;
}

const MONTH_LABELS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

/** Years that have at least one ride, newest first. */
export function seasonYears(events: ReadonlyArray<Pick<CalendarEvent, 'isoDate'>>): number[] {
  const years = new Set<number>();
  for (const e of events) {
    const info = parseDateInfo(e.isoDate);
    if (info) years.add(info.year);
  }
  return Array.from(years).sort((a, b) => b - a);
}

/** The season to open: today's year when it has rides, else the newest one with rides. */
export function defaultSeasonYear(
  events: ReadonlyArray<Pick<CalendarEvent, 'isoDate'>>,
  todayIso: string
): number {
  const current = Number(todayIso.slice(0, 4));
  const years = seasonYears(events);
  return years.includes(current) || years.length === 0 ? current : years[0];
}

export function buildSeasonGrid(
  events: ReadonlyArray<CalendarEvent>,
  members: ReadonlyArray<SeasonMember>,
  attendanceMap: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  year: number,
  todayIso: string
): SeasonGrid {
  const rides: SeasonRide[] = [];
  for (const e of events) {
    const info = parseDateInfo(e.isoDate);
    if (!info || info.year !== year) continue;
    rides.push({
      id: e.id,
      isoDate: info.isoDate,
      location: e.location,
      day: info.day,
      month: info.month,
      weekend: info.isWeekend,
      future: info.isoDate > todayIso,
    });
  }
  rides.sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.id.localeCompare(b.id));

  const months: SeasonMonth[] = [];
  for (const ride of rides) {
    const last = months[months.length - 1];
    if (last && last.month === ride.month) last.span += 1;
    else months.push({ month: ride.month, label: MONTH_LABELS[ride.month - 1], span: 1 });
  }

  const rows: SeasonRow[] = members.map((m) => {
    const attended: string[] = [];
    const cells = rides.map((ride): SeasonCellState => {
      // Riders ticked ahead of a ride (the poll's respondents) have not ridden it yet.
      if (ride.future) return 'future';
      if (attendanceMap[ride.id]?.[m.id]) {
        attended.push(ride.isoDate);
        return 'present';
      }
      return 'absent';
    });
    const stats = calculateMemberCarres(attended, year);
    return {
      id: m.id,
      name: m.name,
      group: m.group,
      cells,
      carres: stats.carres,
      rides: stats.physicalRides,
    };
  });
  // Most faithful first, then by name, so the grid reads like the leaderboard.
  rows.sort(
    (a, b) => b.carres - a.carres || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
  );

  const rideIds = new Set(rides.map((r) => r.id));
  const yearEvents = events.filter((e) => rideIds.has(e.id));
  return {
    year,
    rides,
    months,
    rows,
    max: getPossibleCarresCount(yearEvents, year),
    maxToDate: getPossibleCarresCount(yearEvents, year, { maxIsoDate: todayIso }),
  };
}

/** Screen-reader reading of one cell. */
export function seasonCellText(state: SeasonCellState): string {
  return state === 'present' ? 'présent' : state === 'future' ? 'à venir' : 'absent';
}
