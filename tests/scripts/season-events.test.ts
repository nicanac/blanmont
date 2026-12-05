import { describe, it, expect } from 'vitest';
import { buildTemplates, planSeed, weekdayOf, weekendDates } from '@/scripts/lib/season-events';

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
});
