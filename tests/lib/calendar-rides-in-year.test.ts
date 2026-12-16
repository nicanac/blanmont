import { describe, expect, it } from 'vitest';
import { ridesInYear } from '@/app/calendrier/calendar-helpers';

describe('ridesInYear (#565)', () => {
  const events = [
    { isoDate: '2025-12-28' },
    { isoDate: '2026-01-03' },
    { isoDate: '2026-12-27' },
    { isoDate: '2027-01-02' },
    { isoDate: '' },
  ];

  it('counts only the rides of the given year', () => {
    expect(ridesInYear(events, 2026)).toBe(2);
    expect(ridesInYear(events, 2027)).toBe(1);
  });

  it('is 0 for a year without rides', () => {
    expect(ridesInYear(events, 2030)).toBe(0);
    expect(ridesInYear([], 2026)).toBe(0);
  });
});
