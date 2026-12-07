import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '@/app/types';
import {
  PLANNER_COLUMNS,
  addDays,
  buildPlannerYear,
  groupInitial,
  groupTone,
  longDayLabel,
  plannerMove,
  rideToQuick,
  suggestRide,
  weekdayOf,
} from '@/app/admin/events/planning/year-planner';
import { plannerYear } from '@/app/admin/events/planning/planner-year';

function ride(id: string, isoDate: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id,
    isoDate,
    location: `Lieu ${id}`,
    distances: '',
    departure: '',
    address: '',
    remarks: '',
    alternative: '',
    group: 'Blanmont',
    ...extra,
  };
}

describe('buildPlannerYear', () => {
  it('lays out twelve weekday-aligned months that fit the 37 columns', () => {
    const planner = buildPlannerYear([], 2027, '2026-12-07');
    expect(planner.months).toHaveLength(12);
    // 1 January 2027 is a Friday, 1 March 2027 a Monday.
    expect(planner.months[0].offset).toBe(4);
    expect(planner.months[2].offset).toBe(0);
    expect(planner.months[1].days).toHaveLength(28);
    for (const month of planner.months) {
      expect(month.offset + month.days.length).toBeLessThanOrEqual(PLANNER_COLUMNS);
      for (const day of month.days) {
        expect(day.column % 7).toBe(day.weekday);
        expect(day.isWeekend).toBe(day.weekday >= 5);
      }
    }
  });

  it('places rides on their day, earliest departure first, and counts them', () => {
    const planner = buildPlannerYear(
      [
        ride('late', '2027-03-06', { departure: '13:00' }),
        ride('early', '2027-03-06', { departure: '08:30' }),
        ride('other-year', '2026-03-07'),
        ride('april', '2027-04-10'),
      ],
      2027,
      '2026-12-07',
    );
    const march6 = planner.months[2].days[5];
    expect(march6.iso).toBe('2027-03-06');
    expect(march6.events.map((e) => e.id)).toEqual(['early', 'late']);
    expect(planner.months[2].rides).toBe(2);
    expect(planner.rides).toBe(3);
  });

  it('counts only the open weekends still to come', () => {
    // 2027 has 52 Saturdays and 52 Sundays; one Saturday holds a ride.
    const all = buildPlannerYear([ride('a', '2027-01-02')], 2027, '2026-12-07');
    expect(all.openSaturdays).toBe(51);
    expect(all.openSundays).toBe(52);
    // From 1 July 2027 on: the first half of the year is past.
    const later = buildPlannerYear([], 2027, '2027-07-01');
    expect(later.openSaturdays).toBe(26);
    expect(later.months[6].days[0].isToday).toBe(true);
    expect(later.months[5].days[29].isPast).toBe(true);
  });
});

describe('public holidays in the planner', () => {
  it('flags each holiday on its day and lists them with their rides', () => {
    const planner = buildPlannerYear([ride('easter', '2027-03-29')], 2027, '2027-03-01');
    expect(planner.months[2].days[28].holiday).toBe('Lundi de Pâques');
    expect(planner.months[2].days[29].holiday).toBeUndefined();
    expect(planner.holidays).toHaveLength(12);
    expect(planner.holidays[2]).toEqual({
      iso: '2027-03-29',
      name: 'Lundi de Pâques',
      weekday: 0,
      isPast: false,
      rides: 1,
    });
    expect(planner.holidays[0].isPast).toBe(true);
  });
});

describe('plannerMove', () => {
  it('moves by day and stays inside the year', () => {
    expect(plannerMove('2027-03-31', 'ArrowRight', 'linear')).toBe('2027-04-01');
    expect(plannerMove('2027-01-01', 'ArrowLeft', 'linear')).toBeNull();
    expect(plannerMove('2027-12-31', 'ArrowRight', 'months')).toBeNull();
  });

  it('keeps the column between month rows in the linear layout', () => {
    // Saturday 6 March 2027 (column 5) → the Saturday in column 5 of April (3 April, offset 3).
    expect(plannerMove('2027-03-06', 'ArrowDown', 'linear')).toBe('2027-04-03');
    expect(weekdayOf(2027, 3, 3)).toBe(5);
    // A column past the end of the month above lands on its last day.
    expect(plannerMove('2027-03-31', 'ArrowUp', 'linear')).toBe('2027-02-28');
    expect(plannerMove('2027-01-15', 'ArrowUp', 'linear')).toBeNull();
  });

  it('moves by week in the month cards, by month with Page keys', () => {
    expect(plannerMove('2027-03-06', 'ArrowDown', 'months')).toBe('2027-03-13');
    expect(plannerMove('2027-03-31', 'PageDown', 'months')).toBe('2027-04-30');
    expect(plannerMove('2027-03-15', 'Home', 'linear')).toBe('2027-03-01');
    expect(plannerMove('2027-02-10', 'End', 'linear')).toBe('2027-02-28');
    expect(plannerMove('2027-03-01', 'Home', 'linear')).toBeNull();
    expect(plannerMove('2027-03-01', 'a', 'linear')).toBeNull();
  });
});

describe('ride helpers', () => {
  it('gives each group an ink and a letter', () => {
    expect(groupTone('Blanmont')).toBe('brand');
    expect(groupTone('Gravel')).toBe('bistre');
    expect(groupTone('VTT')).toBe('vert');
    expect(groupTone('Spécial')).toBe('hydro');
    expect(groupTone('')).toBe('brand');
    expect(groupTone('Rando')).toBe('ink');
    expect(groupInitial('vtt')).toBe('V');
    expect(groupInitial(undefined)).toBe('B');
  });

  it('suggests the format of the last ride on the same weekday', () => {
    const events = [
      ride('sat-old', '2026-11-28', { departure: '09:00', distances: '70 km', group: 'Blanmont' }),
      ride('sat-new', '2026-12-05', { departure: '13:00', distances: '60/80 km', group: 'Gravel' }),
      ride('sun', '2026-12-06', { departure: '08:30', distances: '100 km' }),
      ride('sat-future', '2027-01-09', { departure: '10:00' }),
    ];
    // Saturday 2 January 2027.
    expect(suggestRide('2027-01-02', events)).toEqual({
      isoDate: '2027-01-02',
      departure: '13:00',
      location: '',
      distances: '60/80 km',
      group: 'Gravel',
      remarks: '',
      alternative: '',
    });
    // No earlier Wednesday ride: empty format, club group.
    expect(suggestRide('2027-01-06', events)).toMatchObject({ departure: '', group: 'Blanmont' });
  });

  it('reads the quick form of a ride and names days in French', () => {
    expect(
      rideToQuick(ride('x', '2027-05-01', { departure: '09:00', group: '', alternative: 'VTT si pluie' })),
    ).toMatchObject({
      location: 'Lieu x',
      departure: '09:00',
      group: 'Blanmont',
      alternative: 'VTT si pluie',
    });
    expect(longDayLabel('2027-03-06')).toBe('samedi 6 mars 2027');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
});

describe('plannerYear', () => {
  it('takes a sensible ?annee=, else the current or coming season', () => {
    expect(plannerYear('2028', '2026-12-07')).toBe(2028);
    expect(plannerYear(['2025'], '2026-06-01')).toBe(2025);
    expect(plannerYear('1999', '2026-06-01')).toBe(2026);
    expect(plannerYear('abc', '2026-06-01')).toBe(2026);
    expect(plannerYear(undefined, '2026-10-31')).toBe(2026);
    expect(plannerYear(undefined, '2026-11-01')).toBe(2027);
  });
});
