import { describe, it, expect } from 'vitest';
import {
  buildTemplates,
  defaultPrefillPeriods,
  isIsoDate,
  periodError,
  planSeed,
  weekdayOf,
  weekendDates,
} from '@/app/lib/season-prefill';

const ride = (isoDate: string, departure: string, location = 'Club Blanmont') => ({
  isoDate,
  departure,
  location,
  address: 'FECHERE',
  distances: '60-90',
  group: 'Blanmont',
  remarks: '',
  alternative: '',
});

describe('season events', () => {
  it('lists every Saturday and Sunday of Q1 2027', () => {
    const dates = weekendDates('2027-01-01', '2027-03-31');
    expect(dates[0]).toBe('2027-01-02');
    expect(dates).toContain('2027-03-28');
    expect(dates).toHaveLength(26);
    expect(dates.every((d) => [0, 6].includes(weekdayOf(d)))).toBe(true);
  });

  it('builds one template per weekday from the most common value, ignoring other months', () => {
    const t = buildTemplates(
      [
        ride('2026-10-03', '13h00'),
        ride('2026-10-10', '13h00'),
        ride('2026-10-17', '14h00'),
        ride('2026-10-04', '9h00'),
        ride('2026-09-26', '8h30'),
      ],
      '2026-10-01',
      '2026-11-30'
    );
    expect(t.get(6)?.departure).toBe('13h00');
    expect(t.get(0)?.departure).toBe('9h00');
  });

  it('skips taken dates and refuses a weekday without a source ride', () => {
    const t = buildTemplates([ride('2026-10-03', '13h00'), ride('2026-10-04', '9h00')], '2026-10-01', '2026-11-30');
    const plan = planSeed(t, ['2027-01-02'], '2027-01-01', '2027-01-10');
    expect(plan.skipped).toEqual(['2027-01-02']);
    expect(plan.create.map((r) => r.isoDate)).toEqual(['2027-01-03', '2027-01-09', '2027-01-10']);
    expect(() => planSeed(new Map(), [], '2027-01-01', '2027-01-10')).toThrow(/Saturday/);
  });

  it('defaults to the next three months, modelled on the two months before the current one', () => {
    expect(defaultPrefillPeriods('2026-12-05')).toEqual({
      from: '2027-01-01',
      to: '2027-03-31',
      refFrom: '2026-10-01',
      refTo: '2026-11-30',
    });
    expect(defaultPrefillPeriods('2026-03-15')).toEqual({
      from: '2026-04-01',
      to: '2026-06-30',
      refFrom: '2026-01-01',
      refTo: '2026-02-28',
    });
  });

  it('validates dates and periods', () => {
    expect(isIsoDate('2027-02-28')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('27-02-28')).toBe(false);
    expect(isIsoDate('2027-13-01')).toBe(false);
    expect(isIsoDate('2027-01-40')).toBe(false);
    expect(periodError('Période', '2027-01-01', '2027-03-31')).toBeNull();
    expect(periodError('Période', '2027-03-31', '2027-01-01')).toMatch(/précède/);
    expect(periodError('Période', '2027-01-01', '2028-06-01')).toMatch(/366/);
    expect(periodError('Période', 'x', '2027-01-01')).toMatch(/invalides/);
  });
});
