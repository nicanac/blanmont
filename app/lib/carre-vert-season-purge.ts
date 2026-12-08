/**
 * Takes a wrongly loaded Carré Vert season back out of the database (e.g. the 2023 workbook that
 * was loaded as 2024). Pure: it only decides what to remove; `scripts/purge-carre-vert-season.ts`
 * applies the plan.
 *
 * What it removes, for the given year only (every other season is left as it is):
 *   - the calendar rides the season import created (their remarks say so), never a ride an admin added;
 *   - the attendance of every ride of that year;
 *   - the year's dates of every member, with the member's `rides` recomputed.
 *
 * A past season only: the current one is live (weekend poll, pointage) and is never purged.
 */
import type { CalendarEvent } from '@/app/types';
import { calculateMemberCarres } from './carreVert';

/** The remark `applySeasonImport` writes on the rides it creates (`Saison 2024 : reprise du tableau des sorties`). */
export const seasonImportRemark = (year: number): string => `Saison ${year} : reprise du tableau des sorties`;

export interface PurgeEntry {
  id: string;
  name: string;
  rides: number;
  dates?: string[];
}

export interface PurgePlan {
  year: number;
  /** Rides created by the season import: deleted. */
  eventsToDelete: { id: string; isoDate: string }[];
  /** Rides of that year kept (not created by the import): only their attendance is cleared. */
  eventsKept: { id: string; isoDate: string }[];
  /** Attendance records of that year to empty (event id + date, as `setEventAttendance` wants them). */
  attendanceToClear: { eventId: string; isoDate: string }[];
  /** Members with dates in that year: the new dates and the recomputed `rides`. */
  memberUpdates: { id: string; name: string; dates: string[]; rides: number; removed: number; before: number }[];
}

export function planSeasonPurge(input: {
  year: number;
  events: readonly Pick<CalendarEvent, 'id' | 'isoDate' | 'remarks'>[];
  entries: readonly PurgeEntry[];
  attendance: readonly { eventId: string; isoDate?: string; members?: Record<string, unknown> }[];
  /** Injected for tests; defaults to the clock. */
  currentYear?: number;
}): PurgePlan {
  const { year, events, entries, attendance } = input;
  const currentYear = input.currentYear ?? new Date().getFullYear();
  if (!Number.isInteger(year) || year >= currentYear) {
    throw new Error(`Only a past season can be purged (got ${year}, current season is ${currentYear}).`);
  }

  const prefix = `${year}-`;
  const inYear = events.filter((e) => e.isoDate?.startsWith(prefix));
  const remark = seasonImportRemark(year);
  const isImported = (e: Pick<CalendarEvent, 'remarks'>): boolean => (e.remarks ?? '').trim() === remark;

  const dateOfEvent = new Map(inYear.map((e) => [e.id, e.isoDate]));
  const attendanceToClear = attendance
    .filter((a) => (a.isoDate ?? dateOfEvent.get(a.eventId) ?? '').startsWith(prefix))
    .filter((a) => Object.keys(a.members ?? {}).length > 0)
    .map((a) => ({ eventId: a.eventId, isoDate: a.isoDate ?? dateOfEvent.get(a.eventId) ?? '' }));

  const suffix = `/${year}`;
  const memberUpdates = entries
    .map((entry) => {
      const before = entry.dates ?? [];
      const dates = before.filter((d) => !d.endsWith(suffix));
      return {
        id: entry.id,
        name: entry.name,
        dates,
        // Same rule as the season import: every season's dates, one Carré per weekend and per weekday.
        rides: calculateMemberCarres(dates).carres,
        removed: before.length - dates.length,
        before: before.length,
      };
    })
    .filter((u) => u.removed > 0);

  return {
    year,
    eventsToDelete: inYear.filter(isImported).map((e) => ({ id: e.id, isoDate: e.isoDate })),
    eventsKept: inYear.filter((e) => !isImported(e)).map((e) => ({ id: e.id, isoDate: e.isoDate })),
    attendanceToClear,
    memberUpdates,
  };
}
