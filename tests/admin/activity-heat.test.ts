import { describe, it, expect } from 'vitest';
import {
  brusselsParts,
  dailyCounts,
  peakSlot,
  weekHourCounts,
} from '@/app/admin/logs/components/activity-heat';

describe('activity heat (Brussels time)', () => {
  it('reads a timestamp as the Brussels day and hour', () => {
    // Friday 23:30 UTC in winter is Saturday 00:30 in Brussels.
    expect(brusselsParts('2026-12-04T23:30:00Z')).toEqual({ day: 5, hour: 0, date: '2026-12-05' });
    // Summer time: 07:00 UTC is 09:00.
    expect(brusselsParts('2026-07-01T07:00:00Z')).toEqual({ day: 2, hour: 9, date: '2026-07-01' });
    expect(brusselsParts('not a date')).toBeNull();
  });

  it('counts logs per weekday (Monday first) and hour, and finds the peak', () => {
    const grid = weekHourCounts([
      { timestamp: '2026-12-05T08:10:00Z' }, // Sat 09h
      { timestamp: '2026-12-05T08:50:00Z' }, // Sat 09h
      { timestamp: '2026-12-07T18:00:00Z' }, // Mon 19h
      { timestamp: 'garbage' },
    ]);
    expect(grid).toHaveLength(7);
    expect(grid[5][9]).toBe(2);
    expect(grid[0][19]).toBe(1);
    expect(peakSlot(grid)).toEqual({ day: 5, hour: 9, count: 2 });
    expect(peakSlot(weekHourCounts([]))).toBeNull();
  });

  it('seeds the last 14 Brussels days and counts each', () => {
    const days = dailyCounts(
      [{ timestamp: '2026-12-04T23:30:00Z' }, { timestamp: '2026-11-01T10:00:00Z' }],
      new Date('2026-12-05T10:00:00Z')
    );
    expect(days).toHaveLength(14);
    expect(days[0].date).toBe('2026-11-22');
    expect(days.at(-1)).toEqual({ date: '2026-12-05', count: 1 });
    expect(days.reduce((a, d) => a + d.count, 0)).toBe(1);
  });
});
