/**
 * Loads one old Carré Vert season from the yearly « SORTIES » workbook into Firebase.
 *
 * `planSeasonImport` is pure (what the admin sees before anything is written);
 * `applySeasonImport` writes, for the given year only:
 *   - `leaderboard/<id>/dates` and `rides`: the member's rides of that year, `DD/MM/YYYY`;
 *   - `calendar-events`: one ride per date somebody attended, when the date has none yet (the
 *     leaderboard's « sorties éligibles » counts the year's calendar rides);
 *   - `attendance/<eventId>`: the riders of each ride.
 *
 * Used by the admin page (`/admin/carre-vert/import`) and by `scripts/import-carre-vert-season.ts`.
 */
import type { CalendarEvent } from '@/app/types';
import { calculateMemberCarres, getPossibleCarresCount } from './carreVert';
import {
  matchLeaderboardEntry,
  seasonRideDates,
  type ParsedSeasonSheet,
  type SeasonRow,
} from './carre-vert-season-sheet';
import { createCalendarEvent } from './firebase/calendar';
import { createLeaderboardEntry, updateLeaderboardEntry, type LeaderboardEntry } from './firebase/leaderboard';
import { setEventAttendance, type AttendanceMember, type EventAttendance } from './firebase/attendance';

import { ASSIGN_CREATE, ASSIGN_SKIP } from './carre-vert-season-assign';
import { pluralize } from '@/app/utils/format';
export { ASSIGN_CREATE, ASSIGN_SKIP };

/** Row name → member id, `ASSIGN_CREATE` or `ASSIGN_SKIP`. A row the app matched on its own needs no entry. */
export type SeasonAssignments = Record<string, string>;

export interface PlannedSeasonRow {
  rawName: string;
  /** Rides the member attended in the sheet (a `2` counts: it is a date, not a point). */
  rideCount: number;
  /** The sheet's own total. */
  sheetTotal: number;
  /** Carrés Verts by the app's rule: 1 per weekend, 1 per weekday. */
  carres: number;
  /** The member the app found on its own, or null. */
  matchedId: string | null;
  matchedName: string | null;
}

export interface SeasonImportPlan {
  year: number;
  /** Rows with at least one ride, most rides first. */
  rows: PlannedSeasonRow[];
  /** Sheet rows without any ride: nothing to load. */
  emptyRows: number;
  /** Dates somebody attended. */
  rideDates: string[];
  /** Of those, the dates with no calendar ride yet. */
  newRideDates: string[];
  /** Carrés Verts available that year (a weekend counts once, each weekday ride once). */
  possibleCarres: number;
  /** What the database already holds for that year: loading replaces it for the members of the file. */
  existing: { rides: number; ridesWithAttendance: number; memberDates: number };
}

type PlanEntry = Pick<LeaderboardEntry, 'id' | 'name' | 'dates'>;

/** Reads the sheet against the database: nothing is written. */
export function planSeasonImport(input: {
  sheet: ParsedSeasonSheet;
  events: readonly Pick<CalendarEvent, 'id' | 'isoDate'>[];
  entries: readonly PlanEntry[];
  attendance: readonly Pick<EventAttendance, 'eventId' | 'isoDate' | 'members'>[];
}): SeasonImportPlan {
  const { sheet, events, entries, attendance } = input;
  const year = sheet.year;

  const withRides = sheet.rows.filter((r) => r.rides.length > 0);
  const rows: PlannedSeasonRow[] = withRides
    .map((row) => {
      const entry = matchLeaderboardEntry(entries, row);
      return {
        rawName: row.rawName,
        rideCount: row.rides.length,
        sheetTotal: row.sheetTotal,
        carres: calculateMemberCarres(
          row.rides.map((r) => r.isoDate),
          year
        ).carres,
        matchedId: entry?.id ?? null,
        matchedName: entry?.name ?? null,
      };
    })
    .sort((a, b) => b.carres - a.carres || a.rawName.localeCompare(b.rawName, 'fr'));

  const rideDates = seasonRideDates(sheet);
  const eventDates = new Set(events.map((e) => e.isoDate));
  const prefix = `${year}-`;

  return {
    year,
    rows,
    emptyRows: sheet.rows.length - withRides.length,
    rideDates,
    newRideDates: rideDates.filter((d) => !eventDates.has(d)),
    possibleCarres: getPossibleCarresCount(
      rideDates.map((isoDate) => ({ id: isoDate, isoDate })) as CalendarEvent[],
      year
    ),
    existing: {
      rides: events.filter((e) => e.isoDate?.startsWith(prefix)).length,
      ridesWithAttendance: attendance.filter(
        (a) => a.isoDate?.startsWith(prefix) && Object.keys(a.members ?? {}).length > 0
      ).length,
      memberDates: entries.reduce(
        (sum, e) => sum + (e.dates ?? []).filter((d) => d.endsWith(`/${year}`)).length,
        0
      ),
    },
  };
}

export interface ApplySeasonStats {
  membersUpdated: number;
  membersCreated: number;
  membersSkipped: number;
  ridesCreated: number;
  ridesWithAttendance: number;
}

export interface ApplySeasonInput {
  sheet: ParsedSeasonSheet;
  events: readonly Pick<CalendarEvent, 'id' | 'isoDate'>[];
  entries: readonly LeaderboardEntry[];
  assignments?: SeasonAssignments;
  /** Writes the leaderboard only: no calendar ride, no attendance. */
  datesOnly?: boolean;
  /** Called after each step, for a script's log. */
  log?: (line: string) => void;
}

/** `2023-01-07` → `07/01/2023`, the format of `leaderboard/<id>/dates`. */
const toLeaderboardDate = (iso: string): string => iso.split('-').reverse().join('/');

/** Ids are `<prefix>_<Date.now()>`: two created in the same millisecond collide. */
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The rows that match nobody and have no decision yet: they block the load. */
export function unresolvedRows(
  sheet: ParsedSeasonSheet,
  entries: readonly PlanEntry[],
  assignments: SeasonAssignments = {}
): SeasonRow[] {
  return sheet.rows.filter(
    (row) => row.rides.length > 0 && !assignments[row.rawName] && !matchLeaderboardEntry(entries, row)
  );
}

/** Writes the season. Throws before writing anything when a row has no decision. */
export async function applySeasonImport(input: ApplySeasonInput): Promise<ApplySeasonStats> {
  const { sheet, events, entries, assignments = {}, datesOnly = false } = input;
  const log = input.log ?? (() => {});
  const year = sheet.year;

  // Never write a season the sheet cannot be: 2023's sheet loaded as 2024 gave a member 78 Carrés.
  if (sheet.yearProblem) throw new Error(sheet.yearProblem);

  const open = unresolvedRows(sheet, entries, assignments);
  if (open.length > 0) {
    throw new Error(
      `${pluralize(open.length, 'ligne')} sans membre ni décision : ${open
        .slice(0, 5)
        .map((r) => r.rawName)
        .join(', ')}${open.length > 5 ? '…' : ''}`
    );
  }

  const byId = new Map(entries.map((e) => [e.id, e]));
  const stats: ApplySeasonStats = {
    membersUpdated: 0,
    membersCreated: 0,
    membersSkipped: 0,
    ridesCreated: 0,
    ridesWithAttendance: 0,
  };

  // 1. Who is each row: an existing member, a new one, or nobody. Checked in full before any write.
  const resolved: { row: SeasonRow; entry: LeaderboardEntry | null }[] = [];
  for (const row of sheet.rows.filter((r) => r.rides.length > 0)) {
    const decision = assignments[row.rawName];
    if (decision === ASSIGN_SKIP) {
      stats.membersSkipped++;
    } else if (decision === ASSIGN_CREATE) {
      resolved.push({ row, entry: null });
    } else {
      const entry = decision ? byId.get(decision) : matchLeaderboardEntry(entries, row);
      if (!entry) throw new Error(`Membre introuvable pour ${row.rawName}.`);
      resolved.push({ row, entry });
    }
  }

  // Two rows on one member would overwrite each other's rides.
  const seen = new Map<string, string>();
  for (const { row, entry } of resolved) {
    if (!entry) continue;
    const other = seen.get(entry.id);
    if (other) throw new Error(`${other} et ${row.rawName} désignent le même membre (${entry.name}).`);
    seen.set(entry.id, row.rawName);
  }

  const targets: { row: SeasonRow; entry: LeaderboardEntry }[] = [];
  for (const { row, entry } of resolved) {
    if (entry) {
      targets.push({ row, entry });
      continue;
    }
    const name = `${row.firstName} ${row.lastName}`.trim();
    const created = await createLeaderboardEntry({ name, group: 'A', rides: 0, dates: [] });
    if (!created.success || !created.id) throw new Error(`Création de ${name} impossible : ${created.error}`);
    log(`+ membre ${name}`);
    stats.membersCreated++;
    targets.push({ row, entry: { id: created.id, name, group: 'A', rides: 0, dates: [] } });
    await pause(3);
  }

  // 2. Calendar rides, then who rode each of them.
  if (!datesOnly) {
    const eventIdByDate = new Map(events.map((e) => [e.isoDate, e.id]));
    for (const isoDate of seasonRideDates(sheet).filter((d) => !eventIdByDate.has(d))) {
      const created = await createCalendarEvent({
        isoDate,
        location: 'Sortie Club',
        distances: '',
        departure: '09:00',
        address: '',
        remarks: `Saison ${year} : reprise du tableau des sorties`,
        alternative: '',
        group: 'All',
      });
      if (!created.success || !created.id) throw new Error(`Création de la sortie du ${isoDate} impossible : ${created.error}`);
      eventIdByDate.set(isoDate, created.id);
      stats.ridesCreated++;
      await pause(3);
    }

    const markedAt = new Date().toISOString();
    const ridersByDate = new Map<string, Record<string, AttendanceMember>>();
    for (const { row, entry } of targets) {
      for (const ride of row.rides) {
        const riders = ridersByDate.get(ride.isoDate) ?? {};
        riders[entry.id] = { memberId: entry.id, name: entry.name, group: entry.group || 'A', markedAt };
        ridersByDate.set(ride.isoDate, riders);
      }
    }
    for (const [isoDate, riders] of ridersByDate) {
      const eventId = eventIdByDate.get(isoDate);
      if (!eventId) continue;
      // The season comes from the sheet: its riders replace any earlier tick of that ride.
      const result = await setEventAttendance(eventId, isoDate, riders);
      if (!result.success) throw new Error(`Présences du ${isoDate} non enregistrées : ${result.error}`);
      stats.ridesWithAttendance++;
    }
    log(`Présences écrites pour ${stats.ridesWithAttendance} sorties.`);
  }

  // 3. The members' dates and rides (all seasons: same rule as a tick).
  for (const { row, entry } of targets) {
    const kept = (entry.dates ?? []).filter((d) => !d.endsWith(`/${year}`));
    const dates = [...kept, ...row.rides.map((r) => toLeaderboardDate(r.isoDate))];
    const result = await updateLeaderboardEntry(entry.id, { dates, rides: calculateMemberCarres(dates).carres });
    if (!result.success) throw new Error(`Mise à jour de ${entry.name} impossible : ${result.error}`);
    stats.membersUpdated++;
  }
  log(`Classement mis à jour pour ${stats.membersUpdated} membres.`);

  return stats;
}
