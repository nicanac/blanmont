import { describe, it, expect } from 'vitest';
import {
  alignTimelinesByDay,
  cumulativeSeries,
  seasonSeries,
  summarizeTimeline,
} from '@/app/lib/timelineCompare';
import type { WeeklyTimelinePoint } from '@/app/lib/clubStatistics';

const ride = (isoDate: string, count: number, distance = 80): WeeklyTimelinePoint => {
  const [y, m, d] = isoDate.split('-');
  return {
    week: `${d}/${m}/${y}`,
    isoDate,
    count,
    month: Number(m),
    distance,
    elevation: 500,
    pelotonKm: count * distance,
  };
};

const season2025 = [ride('2025-03-01', 10), ride('2025-04-19', 35), ride('2025-06-07', 20)];
const season2024 = [ride('2024-03-02', 8), ride('2024-04-20', 30)];

describe('alignTimelinesByDay', () => {
  it('keeps the selected season as is when there is nothing to compare', () => {
    const rows = alignTimelinesByDay(season2025);
    expect(rows.map((r) => r.key)).toEqual(['03-01', '04-19', '06-07']);
    expect(rows.every((r) => r.current && !r.compare)).toBe(true);
  });

  it('lays both seasons on one calendar, in day-of-year order', () => {
    const rows = alignTimelinesByDay(season2025, season2024);
    expect(rows.map((r) => r.key)).toEqual(['03-01', '03-02', '04-19', '04-20', '06-07']);
    expect(rows[1].compare?.count).toBe(8);
    expect(rows[1].current).toBeUndefined();
  });

  it('puts two rides held the same day of the year on one row', () => {
    const rows = alignTimelinesByDay([ride('2025-05-10', 12)], [ride('2024-05-10', 9)]);
    expect(rows).toHaveLength(1);
    expect(rows[0].current?.count).toBe(12);
    expect(rows[0].compare?.count).toBe(9);
  });
});

describe('seasonSeries', () => {
  it('prints null on the days a season did not ride', () => {
    const rows = alignTimelinesByDay(season2025, season2024);
    expect(seasonSeries(rows, 'current', (w) => w.count)).toEqual([10, null, 35, null, 20]);
    expect(seasonSeries(rows, 'compare', (w) => w.count)).toEqual([null, 8, null, 30, null]);
  });
});

describe('cumulativeSeries', () => {
  it('carries the running total over days off and stops after the last ride', () => {
    const rows = alignTimelinesByDay(season2025, season2024);
    expect(cumulativeSeries(rows, 'current')).toEqual([10, 10, 45, 45, 65]);
    // 2024 stops riding after 20 April here: no flat line into June.
    expect(cumulativeSeries(rows, 'compare')).toEqual([0, 8, 8, 38, null]);
  });
});

describe('summarizeTimeline', () => {
  it('reads the totals, the average and the busiest ride from the rides', () => {
    expect(summarizeTimeline(season2025)).toEqual({
      totalAttendances: 65,
      totalKm: 5200,
      ridesCount: 3,
      avgSize: 21.7,
      peakCount: 35,
      peakDate: '2025-04-19',
    });
  });

  it('prefers the telemetry figures when given', () => {
    const summary = summarizeTimeline(season2025, {
      totalPelotonKm: 9000,
      totalAttendances: 70,
      officialRidesCount: 4,
      avgPelotonSize: 17.5,
      biggestPelotonEvent: { date: '19/04/2025', count: 35 },
    });
    expect(summary).toMatchObject({ totalKm: 9000, ridesCount: 4, avgSize: 17.5, peakDate: '19/04/2025' });
  });

  it('survives an empty season', () => {
    expect(summarizeTimeline([])).toMatchObject({ ridesCount: 0, avgSize: 0, peakCount: 0, peakDate: '' });
  });
});
