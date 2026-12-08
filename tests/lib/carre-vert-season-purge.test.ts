import { describe, expect, it } from 'vitest';
import { planSeasonPurge, seasonImportRemark } from '@/app/lib/carre-vert-season-purge';

// The 2023 day/months loaded as 2024: 07/01/2024 is a Sunday, 08/01 and 10/01 are weekdays.
const events = [
  { id: 'e1', isoDate: '2024-01-07', remarks: seasonImportRemark(2024) },
  { id: 'e2', isoDate: '2024-01-08', remarks: seasonImportRemark(2024) },
  { id: 'e3', isoDate: '2024-06-01', remarks: 'Sortie du club, ajoutée par un admin' },
  { id: 'e4', isoDate: '2023-01-07', remarks: seasonImportRemark(2023) },
  { id: 'e5', isoDate: '2025-01-04', remarks: seasonImportRemark(2025) },
];

const entries = [
  { id: 'a', name: 'Dany Niset', rides: 78, dates: ['7/1/2023', '07/01/2024', '8/1/2024', '10/1/2024', '04/01/2025'] },
  { id: 'b', name: 'Sans 2024', rides: 1, dates: ['7/1/2023'] },
];

const attendance = [
  { eventId: 'e1', isoDate: '2024-01-07', members: { a: {} } },
  { eventId: 'e2', isoDate: '2024-01-08', members: { a: {} } },
  { eventId: 'e3', isoDate: '2024-06-01', members: {} },
  { eventId: 'e4', isoDate: '2023-01-07', members: { a: {}, b: {} } },
];

describe('planSeasonPurge', () => {
  const plan = planSeasonPurge({ year: 2024, events, entries, attendance, currentYear: 2026 });

  it('deletes only the rides the season import created, in that year', () => {
    expect(plan.eventsToDelete.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(plan.eventsKept.map((e) => e.id)).toEqual(['e3']);
  });

  it('clears the attendance of that year only, and only the records that hold riders', () => {
    expect(plan.attendanceToClear).toEqual([
      { eventId: 'e1', isoDate: '2024-01-07' },
      { eventId: 'e2', isoDate: '2024-01-08' },
    ]);
  });

  it('removes the year from each member and recomputes the rides from the other seasons', () => {
    expect(plan.memberUpdates).toHaveLength(1);
    expect(plan.memberUpdates[0]).toMatchObject({
      id: 'a',
      dates: ['7/1/2023', '04/01/2025'],
      rides: 2,
      removed: 3,
      before: 5,
    });
  });

  it('refuses the current season and the future', () => {
    expect(() => planSeasonPurge({ year: 2026, events, entries, attendance, currentYear: 2026 })).toThrow(/past season/);
    expect(() => planSeasonPurge({ year: 2027, events, entries, attendance, currentYear: 2026 })).toThrow(/past season/);
  });
});
