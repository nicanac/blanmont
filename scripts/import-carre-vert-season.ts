/**
 * Load an old Carré Vert season from the club's yearly « SORTIES » workbook (CSV export).
 *
 * The admin does the same from the app, at /admin/carre-vert/import; this is the command-line
 * twin. It writes, for the given year only (every other season is left as it is):
 *   - `leaderboard/<id>/dates` and `rides`: the member's rides of that year, `DD/MM/YYYY`
 *   - `calendar-events`: one ride per date somebody attended, when the date has none yet
 *   - `attendance/<eventId>`: the riders of each ride
 *
 * Repair mode: `--purge --year <YYYY>` takes a WRONGLY loaded past season back out (no file needed):
 * the rides the season import created, that year's attendance and every member's dates of that year.
 * Case it was written for: the 2023 workbook loaded as 2024 (78 Carrés for a member who did 53).
 * Load the right workbook afterwards. Other seasons are never touched.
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

import { parseSeasonSheet } from '../app/lib/carre-vert-season-sheet';
import { FIRST_WEBSITE_SEASON } from '../app/lib/carre-vert-season-assign';

interface Args {
  file: string;
  year: number;
  fixes: Record<string, string>;
  apply: boolean;
  createMissing: boolean;
  datesOnly: boolean;
  purge: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { file: '', year: NaN, fixes: {}, apply: false, createMissing: false, datesOnly: false, purge: false };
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
    else if (a === '--purge') args.purge = true;
    else if (a === '--env') i++; // read above, before the Firebase modules load
    else if (!a.startsWith('--') && !args.file) args.file = a;
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!args.file && !args.purge) throw new Error('Give the CSV file as the first argument.');
  if (!Number.isInteger(args.year) || args.year < 2000 || args.year > 2100) {
    throw new Error('Give the season with --year <YYYY>.');
  }
  if (!args.purge && args.year >= FIRST_WEBSITE_SEASON) {
    throw new Error(`From ${FIRST_WEBSITE_SEASON} on, only the check-ins made on the website count: this season is not imported.`);
  }
  return args;
}

/** `--purge`: removes a wrongly loaded past season (see `planSeasonPurge`). Dry-run unless `--apply`. */
async function runPurge(year: number, apply: boolean): Promise<void> {
  const { isMockMode } = await import('../app/lib/firebase/client');
  if (isMockMode) {
    console.error('❌ Firebase is not configured (mock mode): nothing would be read or written.');
    process.exit(1);
  }
  const { getCalendarEvents, deleteCalendarEvent } = await import('../app/lib/firebase/calendar');
  const { getLeaderboardEntries, updateLeaderboardEntry } = await import('../app/lib/firebase/leaderboard');
  const { getAllAttendance, setEventAttendance } = await import('../app/lib/firebase/attendance');
  const { planSeasonPurge } = await import('../app/lib/carre-vert-season-purge');

  const [events, entries, attendance] = await Promise.all([getCalendarEvents(), getLeaderboardEntries(), getAllAttendance()]);
  const plan = planSeasonPurge({ year, events, entries, attendance });

  console.log(`${apply ? 'APPLY' : 'DRY-RUN'} · purge season ${year}`);
  console.log(`  calendar rides created by the season import (deleted): ${plan.eventsToDelete.length}`);
  console.log(`  other rides of ${year} (kept, attendance cleared):       ${plan.eventsKept.length}`);
  console.log(`  attendance records to empty:                            ${plan.attendanceToClear.length}`);
  console.log(`  members losing their ${year} dates:                      ${plan.memberUpdates.length}`);
  [...plan.memberUpdates]
    .sort((a, b) => b.removed - a.removed)
    .slice(0, 10)
    .forEach((m) => console.log(`    - ${m.name}: ${m.removed} dates removed, rides → ${m.rides}`));

  if (!apply) {
    console.log('
Dry-run: nothing written. Add --apply to write.');
    return;
  }

  for (const a of plan.attendanceToClear) {
    const r = await setEventAttendance(a.eventId, a.isoDate, {});
    if (!r.success) throw new Error(`Attendance of ${a.isoDate} not cleared: ${r.error}`);
  }
  for (const e of plan.eventsToDelete) {
    const r = await deleteCalendarEvent(e.id);
    if (!r.success) throw new Error(`Ride of ${e.isoDate} not deleted: ${r.error}`);
  }
  for (const m of plan.memberUpdates) {
    const r = await updateLeaderboardEntry(m.id, { dates: m.dates, rides: m.rides });
    if (!r.success) throw new Error(`${m.name} not updated: ${r.error}`);
  }
  console.log(`
✅ Done. Season ${year} is empty: load the right workbook with this script.`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.purge) return runPurge(args.year, args.apply);
  const sheet = parseSeasonSheet(readFileSync(args.file, 'utf8'), args.year, { headerFixes: args.fixes });

  // Loaded after dotenv so the Firebase modules see the environment.
  const { isMockMode } = await import('../app/lib/firebase/client');
  if (isMockMode) {
    console.error('❌ Firebase is not configured (mock mode): nothing would be read or written. Pass --env <file> with the credentials.');
    process.exit(1);
  }
  const { getCalendarEvents } = await import('../app/lib/firebase/calendar');
  const { getLeaderboardEntries } = await import('../app/lib/firebase/leaderboard');
  const { getAllAttendance } = await import('../app/lib/firebase/attendance');
  const { planSeasonImport, applySeasonImport, unresolvedRows, ASSIGN_CREATE } = await import(
    '../app/lib/carre-vert-season-import'
  );

  console.log(`${args.apply ? 'APPLY' : 'DRY-RUN'} · season ${args.year} · ${args.file}`);
  if (sheet.yearProblem) {
    // Refused even in dry-run: the plan below would describe a season that is not this one.
    console.error(`❌ ${sheet.yearProblem}`);
    process.exit(1);
  }
  console.log(`${sheet.columns.length} date columns, ${sheet.rows.length} sheet rows`);
  sheet.warnings.forEach((w) => console.log(`  ⚠️  ${w}`));
  sheet.columnIssues.forEach((c) =>
    console.log(`  ⚠️  column « ${c.label} »: ${c.reasons.join(', ')}${c.suggestion ? ` (maybe ${c.suggestion})` : ''}`)
  );

  const [events, entries, attendance] = await Promise.all([getCalendarEvents(), getLeaderboardEntries(), getAllAttendance()]);
  const plan = planSeasonImport({ sheet, events, entries, attendance });

  console.log(
    `In the database already: ${plan.existing.rides} calendar rides, ${plan.existing.ridesWithAttendance} rides with attendance, ${plan.existing.memberDates} member dates in ${args.year}.`
  );
  const unmatched = plan.rows.filter((r) => !r.matchedId);
  console.log(`\nRows with at least one ride: ${plan.rows.length} (${plan.emptyRows} empty rows skipped)`);
  console.log(`  matched to a member: ${plan.rows.length - unmatched.length}`);
  console.log(`  no member found:     ${unmatched.length}`);
  unmatched.forEach((r) => console.log(`    - ${r.rawName} (${r.rideCount} rides, ∑ ${r.sheetTotal}, app ${r.carres})`));
  console.log(
    `\nRide dates in the sheet: ${plan.rideDates.length} · calendar rides to create: ${args.datesOnly ? 0 : plan.newRideDates.length} · possible Carrés: ${plan.possibleCarres}`
  );

  if (!args.apply) {
    console.log('\nDry-run: nothing written. Add --apply to write.');
    return;
  }

  const assignments: Record<string, string> = {};
  if (args.createMissing) unmatched.forEach((r) => (assignments[r.rawName] = ASSIGN_CREATE));
  const open = unresolvedRows(sheet, entries, assignments);
  if (open.length > 0) {
    console.error(`\n❌ ${open.length} sheet rows match no member. Fix the names, or add --create-missing to create them.`);
    process.exit(1);
  }

  const stats = await applySeasonImport({
    sheet,
    events,
    entries,
    assignments,
    datesOnly: args.datesOnly,
    log: (line) => console.log(line),
  });
  console.log('\n✅ Done.', stats);
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error);
  process.exit(1);
});
