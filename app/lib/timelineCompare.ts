/**
 * Lays two seasons of the ride timeline on one calendar so the attendance chart can draw
 * a comparison year over the selected one. Rides of different years fall on different
 * dates (Saturday 19 April 2025, Saturday 20 April 2024), so each row is a day of the year
 * (MM-DD) and carries the ride of each season held that day, if any.
 */
import type { WeeklyTimelinePoint } from '@/app/lib/clubStatistics';

export interface AlignedTimelineRow {
  /** Day of the year, `MM-DD`: sorts the rows in calendar order. */
  key: string;
  /** Ride of the selected season held that day. */
  current?: WeeklyTimelinePoint;
  /** Ride of the comparison season held that day. */
  compare?: WeeklyTimelinePoint;
}

/** `MM-DD` of a ride, or its display week when it has no ISO date. */
function dayKey(point: WeeklyTimelinePoint): string {
  return /^\d{4}-\d{2}-\d{2}/.test(point.isoDate) ? point.isoDate.slice(5, 10) : point.week;
}

/**
 * One row per day that holds a ride in either season, in calendar order. Without a
 * comparison season the rows are the selected season's rides, in their own order.
 */
export function alignTimelinesByDay(
  current: WeeklyTimelinePoint[],
  compare?: WeeklyTimelinePoint[]
): AlignedTimelineRow[] {
  if (!compare) return current.map((point) => ({ key: dayKey(point), current: point }));

  const rows = new Map<string, AlignedTimelineRow>();
  const place = (point: WeeklyTimelinePoint, side: 'current' | 'compare'): void => {
    const key = dayKey(point);
    const row = rows.get(key) ?? { key };
    row[side] = point;
    rows.set(key, row);
  };
  current.forEach((point) => place(point, 'current'));
  compare.forEach((point) => place(point, 'compare'));
  return Array.from(rows.values()).sort((a, b) => a.key.localeCompare(b.key));
}

/** One value per row for one season: the ride's figure, or null on a day it did not ride. */
export function seasonSeries(
  rows: AlignedTimelineRow[],
  side: 'current' | 'compare',
  value: (point: WeeklyTimelinePoint) => number
): (number | null)[] {
  return rows.map((row) => {
    const point = row[side];
    return point ? value(point) : null;
  });
}

/**
 * Running total of attendances for one season on the shared calendar: carried over the
 * days it did not ride, and null after its last ride, so a season still in progress does
 * not draw a flat line into the months it has not ridden yet.
 */
export function cumulativeSeries(
  rows: AlignedTimelineRow[],
  side: 'current' | 'compare'
): (number | null)[] {
  let lastRide = -1;
  rows.forEach((row, i) => {
    if (row[side]) lastRide = i;
  });
  let total = 0;
  return rows.map((row, i) => {
    if (i > lastRide) return null;
    total += row[side]?.count ?? 0;
    return total;
  });
}

/** Headline figures of one season's timeline, the same way the KPI strip reads them. */
export interface TimelineSummary {
  totalAttendances: number;
  totalKm: number;
  ridesCount: number;
  avgSize: number;
  peakCount: number;
  /** ISO date of the busiest ride, or the display date when it has none. */
  peakDate: string;
}

/** Totals, average and busiest ride of a season; the telemetry figures win when given. */
export function summarizeTimeline(
  weekly: WeeklyTimelinePoint[],
  telemetry?: {
    totalPelotonKm: number;
    totalAttendances: number;
    officialRidesCount: number;
    avgPelotonSize: number;
    biggestPelotonEvent: { date: string; count: number } | null;
  }
): TimelineSummary {
  const totalAttendances = telemetry?.totalAttendances ?? weekly.reduce((s, w) => s + w.count, 0);
  const totalKm = telemetry?.totalPelotonKm ?? weekly.reduce((s, w) => s + w.pelotonKm, 0);
  const ridesCount = telemetry?.officialRidesCount ?? weekly.length;
  const avgSize =
    telemetry?.avgPelotonSize ??
    (ridesCount > 0 ? Math.round((totalAttendances / ridesCount) * 10) / 10 : 0);

  let peakCount = telemetry?.biggestPelotonEvent?.count ?? 0;
  let peakDate = telemetry?.biggestPelotonEvent?.date ?? '';
  if (!peakCount) {
    weekly.forEach((w) => {
      if (w.count > peakCount) {
        peakCount = w.count;
        peakDate = w.isoDate || w.week;
      }
    });
  }
  return { totalAttendances, totalKm, ridesCount, avgSize, peakCount, peakDate };
}
