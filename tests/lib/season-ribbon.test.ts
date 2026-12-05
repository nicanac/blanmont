import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '@/app/types';
import { rideTickState, ribbonMonthLabel, seasonRibbon } from '@/app/calendrier/season-ribbon';

const ride = (id: string, isoDate: string, alternative = ''): CalendarEvent => ({
  id,
  isoDate,
  location: 'Blanmont',
  distances: '70-90',
  departure: '9h',
  address: '',
  remarks: '',
  alternative,
  group: '',
});

// Rides before 30 November are over.
const isDone = (e: CalendarEvent): boolean => e.isoDate < '2026-11-30';

describe('rideTickState', () => {
  it('puts the next ride first, then ridden, then the rain plan, then the rest', () => {
    expect(rideTickState(ride('a', '2026-12-05', 'Raccourci'), isDone, 'a')).toBe('next');
    expect(rideTickState(ride('b', '2026-03-01', 'Raccourci'), isDone, 'a')).toBe('done');
    expect(rideTickState(ride('c', '2026-12-12', 'Raccourci'), isDone, 'a')).toBe('rain');
    expect(rideTickState(ride('d', '2026-12-12', '   '), isDone, 'a')).toBe('planned');
    expect(rideTickState(ride('e', '2026-12-13'), isDone, null)).toBe('planned');
  });
});

describe('seasonRibbon', () => {
  const events = [
    ride('mar-8', '2026-03-08'),
    ride('mar-1', '2026-03-01'),
    ride('dec-12', '2026-12-12', 'Féchère - 13h'),
    ride('dec-5', '2026-12-05'),
    ride('dec-19', '2026-12-19'),
    ride('other-year', '2025-12-06'),
    ride('no-date', ''),
  ];
  const data = seasonRibbon(events, 2026, isDone, 'dec-5');

  it('has twelve months and counts only the rides of the year', () => {
    expect(data.months).toHaveLength(12);
    expect(data.total).toBe(5);
    expect(data.done).toBe(2);
  });

  it('gives one tick per ride, in date order, with its state', () => {
    expect(data.months[2].ticks.map((t) => [t.id, t.state])).toEqual([
      ['mar-1', 'done'],
      ['mar-8', 'done'],
    ]);
    expect(data.months[11].ticks.map((t) => [t.id, t.state])).toEqual([
      ['dec-5', 'next'],
      ['dec-12', 'rain'],
      ['dec-19', 'planned'],
    ]);
    expect(data.months[11]).toMatchObject({ total: 3, done: 0, rain: 1, hasNext: true });
    expect(data.months[0].ticks).toEqual([]);
  });

  it('counts a next ride that has already started as ridden', () => {
    const today = seasonRibbon([ride('t', '2026-11-29')], 2026, isDone, 't');
    expect(today.months[10]).toMatchObject({ done: 1, hasNext: true });
    expect(today.months[10].ticks[0].state).toBe('next');
  });
});

describe('ribbonMonthLabel', () => {
  const data = seasonRibbon(
    [ride('a', '2026-03-01'), ride('b', '2026-03-08'), ride('c', '2026-12-05'), ride('d', '2026-12-12', 'R')],
    2026,
    isDone,
    'c'
  );

  it('reads the counts in words', () => {
    expect(ribbonMonthLabel(data.months[2], 2026)).toBe('Mars 2026 : 2 sorties, 2 roulées');
    expect(ribbonMonthLabel(data.months[11], 2026)).toBe(
      'Décembre 2026 : 2 sorties, 1 avec raccourci, dont la prochaine sortie'
    );
    expect(ribbonMonthLabel(data.months[0], 2026)).toBe('Janvier 2026 : aucune sortie');
  });

  it('uses the singular for one ride', () => {
    const one = seasonRibbon([ride('a', '2026-05-03')], 2026, isDone, null);
    expect(ribbonMonthLabel(one.months[4], 2026)).toBe('Mai 2026 : 1 sortie, 1 roulée');
  });
});
