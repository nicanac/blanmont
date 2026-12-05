/**
 * Pure logic for scripts/seed-winter-events.ts: derive a Saturday and a Sunday ride
 * template from the events of an existing period, then lay it over every Saturday and
 * Sunday of a new period. No Firebase access here, so it is unit-tested.
 */
import type { CalendarEvent } from '../../app/types';

/** The fields a seeded ride copies from its template. Trace fields are ride-specific and never copied. */
export const TEMPLATE_FIELDS = [
  'departure',
  'location',
  'address',
  'distances',
  'group',
  'remarks',
  'alternative',
] as const;

export type TemplateField = (typeof TEMPLATE_FIELDS)[number];
export type RideTemplate = Record<TemplateField, string>;

/** Weekday of a YYYY-MM-DD date (0 = Sunday … 6 = Saturday), computed in UTC so it never shifts. */
export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

/** Most frequent value of a list; ties go to the latest one (lists are in date order). */
function mode(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = '';
  let bestCount = -1;
  for (const v of values) {
    const c = counts.get(v) ?? 0;
    if (c >= bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

/**
 * One template per weekday found in the source events (only Saturday = 6 and Sunday = 0 matter),
 * each field being the most common value among that weekday's events.
 */
export function buildTemplates(
  events: Pick<CalendarEvent, 'isoDate' | TemplateField>[],
  from: string,
  to: string
): Map<number, RideTemplate> {
  const inRange = events
    .filter((e) => e.isoDate >= from && e.isoDate <= to)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  const templates = new Map<number, RideTemplate>();
  for (const day of [6, 0]) {
    const sameDay = inRange.filter((e) => weekdayOf(e.isoDate) === day);
    if (sameDay.length === 0) continue;
    const template = {} as RideTemplate;
    for (const field of TEMPLATE_FIELDS) template[field] = mode(sameDay.map((e) => e[field] ?? ''));
    templates.set(day, template);
  }
  return templates;
}

/** Every Saturday and Sunday from `from` to `to` (inclusive), in date order. */
export function weekendDates(from: string, to: string): string[] {
  const dates: string[] = [];
  const end = new Date(`${to}T00:00:00Z`).getTime();
  for (let t = new Date(`${from}T00:00:00Z`).getTime(); t <= end; t += 86_400_000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    const day = weekdayOf(iso);
    if (day === 6 || day === 0) dates.push(iso);
  }
  return dates;
}

export interface SeedPlan {
  create: (RideTemplate & { isoDate: string })[];
  /** Dates left alone because a ride already exists on them. */
  skipped: string[];
}

/** The rides to create: one per weekend date without an existing ride, built from the weekday's template. */
export function planSeed(
  templates: Map<number, RideTemplate>,
  existingDates: Iterable<string>,
  from: string,
  to: string
): SeedPlan {
  const taken = new Set(existingDates);
  const plan: SeedPlan = { create: [], skipped: [] };
  for (const isoDate of weekendDates(from, to)) {
    if (taken.has(isoDate)) {
      plan.skipped.push(isoDate);
      continue;
    }
    const template = templates.get(weekdayOf(isoDate));
    if (!template) throw new Error(`No source ride on a ${weekdayOf(isoDate) === 6 ? 'Saturday' : 'Sunday'}: cannot build ${isoDate}.`);
    plan.create.push({ isoDate, ...template });
  }
  return plan;
}
