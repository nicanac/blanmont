/**
 * Load an old Carré Vert season from the club's yearly « SORTIES » workbook (CSV export).
 *
 * What it writes, for the given year only (every other season is left as it is):
 *   - `leaderboard/<id>/dates` and `rides`: the member's rides of that year, `DD/MM/YYYY`
 *   - `calendar-events`: one ride per date somebody attended, when the date has none yet
 *     (the leaderboard's « sorties éligibles » counts the year's calendar rides)
 *   - `attendance/<eventId>`: the riders of each ride
 *
 * Dry-run by default: it reads the database and prints the plan. Nothing is written without --apply.
 *
 *   npx tsx scripts/import-carre-vert-season.ts "<file.csv>" --year 2023 \
 *     --fix 22/02=22/01 --fix 19/03=18/03 --fix 20/03=19/03            # dry-run
 *   … --apply                                                           # write
 *
 * Options:
 *   --fix <label>=<DD/MM>   read a header typo as another date (repeatable)
 *   --create-missing        create a leaderboard member for sheet rows that match nobody (group A)
 *   --dates-only            write leaderboard dates only: no calendar events, no attendance
 *   --env <file>            environment file holding the Firebase credentials (default: the local one in the working directory)
 */
import * as dotenv from 'dotenv';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The env file is chosen before anything reads it: `--env <file>`, else the working directory's own.
const envFlag = process.argv.indexOf('--env');
dotenv.config({ path: resolve(process.cwd(), envFlag !== -1 ? process.argv[envFlag + 1] : '.env.local') });

import {
  matchLeaderboardEntry,
  parseSeasonSheet,
  seasonRideDates,
  type SeasonRow,
} from '../app/lib/carre-vert-season-sheet';
import { calculateMemberCarres } from '../app/lib/carreVert';

interface Args {
  file: string;
  year: number;
  fixes: Record<string, string>;
  apply: boolean;
  createMissing: boolean;
  datesOnly: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    file: '',
    year: NaN,
    fixes: {},
    apply: false,
    createMissing: false,
    datesOnly: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--year') args.year = parseInt(argv[++i], 10);
    else if (a === '--fix') {
      const [from, to] = (argv[++i] ?? '').split('=');
      if (!from || !to) throw new Error('--fix expects <label>=<DD/MM>, e.g. --fix 22/02=22/01');
      args.fixes[from] = to;
    } else if (a === '--apply') args.apply = true;
    else if (a === '--create-missing') args.createMissing = true;
    else if (a === '--dates-only') args.datesOnly = true;
    else if (a === '--env') i++; // read above, before the Firebase modules load
    else if (!a.startsWith('--') && !args.file) args.file = a;
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!args.file) throw new Error('Give the CSV file as the first argument.');
  if (!Number.isInteger(args.year) || args.year < 2000 || args.year > 2100) {
    throw new Error('Give the season with --year <YYYY>.');
  }
  return args;
}

/** `2023-01-07` → `07/01/2023`, the format of `leaderboard/<id>/dates`. */
const toLeaderboardDate = (iso: string) => iso.split('-').reverse().join('/');

/** Entry ids and event ids are `<prefix>_<Date.now()>`: two created in the same millisecond collide. */
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const csv = readFileSync(args.file, 'utf8');
  const sheet = parseSeasonSheet(csv, args.year, { headerFixes: args.fixes });

  // Loaded after dotenv so the Firebase modules see the environment.
  const { isMockMode } = await import('../app/lib/firebase/client');
  if (isMockMode) {
    console.error('❌ Firebase is not configured (mock mode): nothing would be read or written. Pass --env <file> with the credentials.');
    process.exit(1);
  }
  const { getCalendarEvents, createCalendarEvent } = await import('../app/lib/firebase/calendar');
  const { getLeaderboardEntries, createLeaderboardEntry, updateLeaderboardEntry } = await import(
    '../app/lib/firebase/leaderboard'
  );
  const { getAllAttendance, setEventAttendance } = await import('../app/lib/firebase/attendance');

  console.log(`${args.apply ? 'APPLY' : 'DRY-RUN'} · season ${args.year} · ${args.file}`);
  console.log(`${sheet.columns.length} date columns, ${sheet.rows.length} sheet rows`);
  sheet.warnings.forEach((w) => console.log(`  ⚠️  ${w}`));

  const [events, entries, attendance] = await Promise.all([
    getCalendarEvents(),
    getLeaderboardEntries(),
    getAllAttendance(),
  ]);

  const yearPrefix = `${args.year}-`;
  const eventsOfYear = events.filter((e) => e.isoDate?.startsWith(yearPrefix));
  const attendanceOfYear = attendance.filter(
    (a) => a.isoDate?.startsWith(yearPrefix) && Object.keys(a.members ?? {}).length > 0
  );
  const datesOfYearInDb = entries.reduce(
    (sum, e) => sum + (e.dates ?? []).filter((d) => d.endsWith(`/${args.year}`)).length,
    0
  );
  console.log(
    `In the database already: ${eventsOfYear.length} calendar rides, ${attendanceOfYear.length} rides with attendance, ${datesOfYearInDb} member dates in ${args.year}.`
  );

  // 1. Match the sheet rows to the leaderboard.
  const withRides = sheet.rows.filter((r) => r.rides.length > 0);
  const matched: { row: SeasonRow; entry: (typeof entries)[number] }[] = [];
  const unmatched: SeasonRow[] = [];
  for (const row of withRides) {
    const entry = matchLeaderboardEntry(entries, row);
    if (entry) matched.push({ row, entry });
    else unmatched.push(row);
  }
  console.log(
    `\nRows with at least one ride: ${withRides.length} (${sheet.rows.length - withRides.length} empty rows skipped)`
  );
  console.log(`  matched to a member: ${matched.length}`);
  console.log(`  no member found:     ${unmatched.length}`);
  unmatched.forEach((r) => console.log(`    - ${r.rawName} (${r.rides.length} rides, ∑ ${r.sheetTotal})`));

  // 2. Rides that need a calendar event.
  const rideDates = seasonRideDates(sheet);
  const eventDates = new Set(events.map((e) => e.isoDate));
  const newRideDates = rideDates.filter((d) => !eventDates.has(d));
  console.log(
    `\nRide dates in the sheet: ${rideDates.length} · calendar rides to create: ${args.datesOnly ? 0 : newRideDates.length}`
  );

  if (!args.apply) {
    console.log('\nDry-run: nothing written. Add --apply to write.');
    return;
  }

  if (unmatched.length > 0 && !args.createMissing) {
    console.error(
      `\n❌ ${unmatched.length} sheet rows match no member. Fix the names, or add --create-missing to create them.`
    );
    process.exit(1);
  }

  // 3. Members: create the missing ones, then write each member's rides of the year.
  const members = [...matched];
  for (const row of unmatched) {
    const name = `${row.firstName} ${row.lastName}`.trim();
    const created = await createLeaderboardEntry({ name, group: 'A', rides: 0, dates: [] });
    if (!created.success || !created.id) throw new Error(`Could not create member ${name}: ${created.error}`);
    console.log(`  + member ${name}`);
    members.push({ row, entry: { id: created.id, name, group: 'A', rides: 0, dates: [] } });
    await pause(3);
  }

  // 4. Calendar rides, then the attendance of every ride of the sheet.
  const eventIdByDate = new Map(events.map((e) => [e.isoDate, e.id]));
  if (!args.datesOnly) {
    for (const isoDate of newRideDates) {
      const created = await createCalendarEvent({
        isoDate,
        location: 'Sortie Club',
        distances: '',
        departure: '09:00',
        address: '',
        remarks: `Saison ${args.year}: reprise du tableau des sorties`,
        alternative: '',
        group: 'All',
      });
      if (!created.success || !created.id) throw new Error(`Could not create the ${isoDate} ride: ${created.error}`);
      eventIdByDate.set(isoDate, created.id);
      await pause(3);
    }

    const markedAt = new Date().toISOString();
    const byDate = new Map<string, Record<string, { memberId: string; name: string; group: string; markedAt: string }>>();
    for (const { row, entry } of members) {
      for (const ride of row.rides) {
        const day = byDate.get(ride.isoDate) ?? {};
        day[entry.id] = { memberId: entry.id, name: entry.name, group: entry.group || 'A', markedAt };
        byDate.set(ride.isoDate, day);
      }
    }
    for (const [isoDate, riders] of byDate) {
      const eventId = eventIdByDate.get(isoDate);
      if (!eventId) continue;
      // The year is loaded from the sheet: its riders replace any earlier tick of that ride.
      const result = await setEventAttendance(eventId, isoDate, riders);
      if (!result.success) throw new Error(`Could not write the attendance of ${isoDate}: ${result.error}`);
    }
    console.log(`Attendance written for ${byDate.size} rides.`);
  }

  // 5. Leaderboard dates and rides (all years: same rule as the import route).
  let updated = 0;
  for (const { row, entry } of members) {
    const kept = (entry.dates ?? []).filter((d) => !d.endsWith(`/${args.year}`));
    const dates = [...kept, ...row.rides.map((r) => toLeaderboardDate(r.isoDate))];
    const result = await updateLeaderboardEntry(entry.id, {
      dates,
      rides: calculateMemberCarres(dates).carres,
    });
    if (!result.success) throw new Error(`Could not update ${entry.name}: ${result.error}`);
    updated++;
  }
  console.log(`Leaderboard updated for ${updated} members.`);
  console.log('\n✅ Done.');
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error);
  process.exit(1);
});
