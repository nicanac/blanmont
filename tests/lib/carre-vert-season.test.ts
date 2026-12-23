import { describe, it, expect } from 'vitest';
import {
  buildSeasonGrid,
  defaultSeasonYear,
  seasonCellText,
  seasonYears,
} from '@/app/lib/carre-vert-season';
import type { CalendarEvent } from '@/app/types';

const ride = (id: string, isoDate: string, location = 'Blanmont'): CalendarEvent => ({
  id,
  isoDate,
  location,
  distances: '',
  departure: '',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
});

// 2026-03-07 is a Saturday, 03-08 its Sunday, 03-11 a Wednesday, 12-05 a Saturday.
const events = [
  ride('sun', '2026-03-08'),
  ride('sat', '2026-03-07'),
  ride('wed', '2026-03-11', 'Perwez'),
  ride('dec', '2026-12-05'),
  ride('old', '2025-06-14'),
];
const members = [
  { id: 'm1', name: 'Anne', group: 'A' },
  { id: 'm2', name: 'Bruno', group: 'B' },
  { id: 'm3', name: 'Claire', group: 'B' },
];
const attendance = {
  sat: { m1: {}, m2: {} },
  sun: { m1: {} },
  wed: { m1: {} },
};

describe('Carré Vert season grid', () => {
  const grid = buildSeasonGrid(events, members, attendance, 2026, '2026-06-01');

  it('keeps the year rides in date order, grouped by month', () => {
    expect(grid.rides.map((r) => r.id)).toEqual(['sat', 'sun', 'wed', 'dec']);
    expect(grid.months).toEqual([
      { month: 3, label: 'mars', span: 3 },
      { month: 12, label: 'déc.', span: 1 },
    ]);
    expect(grid.rides[2]).toMatchObject({ weekend: false, day: 11, location: 'Perwez' });
  });

  it('marks each cell present, absent or future', () => {
    const anne = grid.rows.find((r) => r.id === 'm1')!;
    const claire = grid.rows.find((r) => r.id === 'm3')!;
    expect(anne.cells).toEqual(['present', 'present', 'present', 'future']);
    expect(claire.cells).toEqual(['absent', 'absent', 'absent', 'future']);
  });

  it('counts a weekend once and each weekday ride once (the Carré Vert rule)', () => {
    const anne = grid.rows.find((r) => r.id === 'm1')!;
    expect(anne.rides).toBe(3);
    expect(anne.carres).toBe(2);
    // Possible: the March weekend, the Wednesday, the December weekend.
    expect(grid.max).toBe(3);
    expect(grid.maxToDate).toBe(2);
  });

  it('puts the most faithful first', () => {
    expect(grid.rows.map((r) => r.name)).toEqual(['Anne', 'Bruno', 'Claire']);
  });

  it('does not count a member pre-ticked on a ride to come: nobody has ridden it', () => {
    const g = buildSeasonGrid(events, members, { dec: { m3: {} } }, 2026, '2026-06-01');
    const claire = g.rows.find((r) => r.id === 'm3')!;
    expect(claire.cells[3]).toBe('future');
    expect(claire.carres).toBe(0);
    // On the day itself the tick counts.
    const onTheDay = buildSeasonGrid(events, members, { dec: { m3: {} } }, 2026, g.rides[3].isoDate);
    expect(onTheDay.rows.find((r) => r.id === 'm3')!.carres).toBe(1);
  });

  it('lists the seasons and opens today’s, else the newest', () => {
    expect(seasonYears(events)).toEqual([2026, 2025]);
    expect(defaultSeasonYear(events, '2026-01-04')).toBe(2026);
    expect(defaultSeasonYear(events, '2027-01-04')).toBe(2026);
    expect(defaultSeasonYear([], '2027-01-04')).toBe(2027);
  });

  it('reads cells in words', () => {
    expect(seasonCellText('present')).toBe('présent');
    expect(seasonCellText('absent')).toBe('absent');
    expect(seasonCellText('future')).toBe('à venir');
  });
});
