/**
 * Seeds the calendar for a period without an official calendar yet: every Saturday and Sunday
 * gets a ride built like the ones of a reference period (default: October and November 2026,
 * the winter schedule: Saturday and Sunday rides).
 *
 * Per weekday, each field (departure, location, address, distances, group, remarks, alternative)
 * takes the most common value among the reference rides of that weekday. Trace fields (gpxUrl,
 * traceId, extraTraces) are ride-specific and are never copied. A date that already has a ride
 * is left alone, so the script can be run again safely.
 *
 * Dry run by default; nothing is written without --apply.
 *
 * Usage (needs FIREBASE_SERVICE_ACCOUNT_KEY and NEXT_PUBLIC_FIREBASE_DATABASE_URL in .env.local):
 *   npx tsx scripts/seed-winter-events.ts
 *   npx tsx scripts/seed-winter-events.ts --apply
 *   npx tsx scripts/seed-winter-events.ts --from 2027-01-01 --to 2027-03-31 \
 *     --ref-from 2026-10-01 --ref-to 2026-11-30 --apply
 */

import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

import { getAdminDatabase } from '../app/lib/firebase/admin';
import type { CalendarEvent } from '../app/types';
import { buildTemplates, planSeed, weekdayOf, TEMPLATE_FIELDS } from '../app/lib/season-prefill';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const from = arg('from', '2027-01-01');
  const to = arg('to', '2027-03-31');
  const refFrom = arg('ref-from', '2026-10-01');
  const refTo = arg('ref-to', '2026-11-30');

  const db = getAdminDatabase();
  const snapshot = await db.ref('calendar-events').once('value');
  const events = Object.values((snapshot.val() ?? {}) as Record<string, CalendarEvent>);

  const templates = buildTemplates(events, refFrom, refTo);
  console.log(`Reference rides ${refFrom} → ${refTo}: ${events.filter((e) => e.isoDate >= refFrom && e.isoDate <= refTo).length}`);
  for (const [day, template] of templates) {
    console.log(`  ${day === 6 ? 'Saturday' : 'Sunday '} template:`, JSON.stringify(template));
  }

  const plan = planSeed(templates, events.map((e) => e.isoDate), from, to);
  console.log(`\n${from} → ${to}: ${plan.create.length} ride(s) to create, ${plan.skipped.length} date(s) already taken`);
  for (const ride of plan.create) {
    console.log(`  ${ride.isoDate} ${weekdayOf(ride.isoDate) === 6 ? 'Sat' : 'Sun'}  ${ride.departure}  ${ride.location}  ${ride.distances}`);
  }

  if (!apply) {
    console.log('\nDry run: nothing written. Re-run with --apply to create them.');
    return;
  }

  for (const ride of plan.create) {
    const fields = Object.fromEntries(TEMPLATE_FIELDS.map((f) => [f, ride[f]]));
    // Same shape as POST /api/admin/events
    await db.ref('calendar-events').push().set({ isoDate: ride.isoDate, ...fields, createdAt: new Date().toISOString() });
  }
  console.log(`\nCreated ${plan.create.length} ride(s). /calendrier refreshes within the hour.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
