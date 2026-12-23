/**
 * Activity log counts in the club's time zone (Europe/Brussels), whatever the browser's or
 * the server's zone is: a log at 23:30 UTC on a Friday in winter is Saturday 00:30 here.
 */
const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday-first day labels, as the club's calendar reads a week. */
export const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export interface BrusselsParts {
  /** 0 = Monday … 6 = Sunday. */
  day: number;
  hour: number;
  /** YYYY-MM-DD in Brussels. */
  date: string;
}

export function brusselsParts(timestamp: string | number | Date): BrusselsParts | null {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(PARTS.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    day: WEEKDAYS.indexOf(p.weekday),
    hour: Number(p.hour) % 24,
    date: `${p.year}-${p.month}-${p.day}`,
  };
}

/** Counts per day of week (rows, Monday first) and hour (columns 0–23), Brussels time. */
export function weekHourCounts(logs: ReadonlyArray<{ timestamp: string }>): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const log of logs) {
    const p = brusselsParts(log.timestamp);
    if (p && p.day >= 0) grid[p.day][p.hour] += 1;
  }
  return grid;
}

/** The busiest day × hour cell, or null when there is no activity. */
export function peakSlot(grid: number[][]): { day: number; hour: number; count: number } | null {
  let best: { day: number; hour: number; count: number } | null = null;
  grid.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (count > 0 && (!best || count > best.count)) best = { day, hour, count };
    })
  );
  return best;
}

/** Shift a YYYY-MM-DD day by n calendar days (UTC arithmetic on the date alone). */
function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The last `days` Brussels days ending today, oldest first, with their log counts. */
export function dailyCounts(
  logs: ReadonlyArray<{ timestamp: string }>,
  now: Date = new Date(),
  days = 14
): { date: string; count: number }[] {
  const today = brusselsParts(now)?.date ?? now.toISOString().slice(0, 10);
  const counts = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) counts.set(addDays(today, -i), 0);
  for (const log of logs) {
    const p = brusselsParts(log.timestamp);
    if (p && counts.has(p.date)) counts.set(p.date, (counts.get(p.date) ?? 0) + 1);
  }
  return [...counts].map(([date, count]) => ({ date, count }));
}
