import { beforeEach, describe, expect, it, vi } from 'vitest';

const createCalendarEvent = vi.fn();
const createLeaderboardEntry = vi.fn();
const updateLeaderboardEntry = vi.fn();
const setEventAttendance = vi.fn();

vi.mock('@/app/lib/firebase/calendar', () => ({
  createCalendarEvent: (...a: unknown[]) => createCalendarEvent(...a),
}));
vi.mock('@/app/lib/firebase/leaderboard', () => ({
  createLeaderboardEntry: (...a: unknown[]) => createLeaderboardEntry(...a),
  updateLeaderboardEntry: (...a: unknown[]) => updateLeaderboardEntry(...a),
}));
vi.mock('@/app/lib/firebase/attendance', () => ({
  setEventAttendance: (...a: unknown[]) => setEventAttendance(...a),
}));

import { parseSeasonSheet } from '@/app/lib/carre-vert-season-sheet';
import {
  ASSIGN_CREATE,
  ASSIGN_SKIP,
  applySeasonImport,
  planSeasonImport,
  unresolvedRows,
} from '@/app/lib/carre-vert-season-import';
import type { LeaderboardEntry } from '@/app/lib/firebase/leaderboard';

// Calendar 2023: 07/01 Sat, 08/01 Sun, 14/01 Sat, 10/04 Mon (Easter Monday).
const CSV = [
  'SORTIES 2023,,,,,,,,,,,,,',
  'CYCLOS,,07/01,08/01,14/01,21/01,22/01,28/01,29/01,04/02,05/02,11/02,12/02,10/04',
  'Dupont Alice,3,1,2,,,,,,,,,,3',
  'Martin Jean,1,,,1,,,,,,,,,',
  'Inconnu Zoe,1,,,,,,,,,,,,3',
  'Vide Paul,0,,,,,,,,,,,,',
  'PARTICIPATION,,,,,,,,,,,,,',
].join('\n');

const sheet = parseSeasonSheet(CSV, 2023);

const entries = (): LeaderboardEntry[] => [
  { id: 'a', name: 'Alice Dupont', group: 'B', rides: 5, dates: ['01/04/2022', '07/01/2023'] },
  { id: 'j', name: 'Jean Martin', group: 'A', rides: 1, dates: [] },
  { id: 'x', name: 'Xavier Autre', group: 'C', rides: 0, dates: [] },
];

const events = [{ id: 'e1', isoDate: '2023-01-07' }];

beforeEach(() => {
  vi.clearAllMocks();
  createCalendarEvent.mockImplementation(async () => ({
    success: true,
    id: `ev_${createCalendarEvent.mock.calls.length}`,
  }));
  createLeaderboardEntry.mockResolvedValue({ success: true, id: 'new-1' });
  updateLeaderboardEntry.mockResolvedValue({ success: true });
  setEventAttendance.mockResolvedValue({ success: true });
});

describe('planSeasonImport', () => {
  const plan = planSeasonImport({ sheet, events, entries: entries(), attendance: [] });

  it('matches members, skips rows without a ride and sorts by carrés', () => {
    expect(plan.emptyRows).toBe(1);
    expect(plan.rows.map((r) => [r.rawName, r.matchedId])).toEqual([
      ['Dupont Alice', 'a'], // weekend 7-8/01 + Easter Monday = 2
      ['Inconnu Zoe', null],
      ['Martin Jean', 'j'],
    ]);
    expect(plan.rows[0]).toMatchObject({ rideCount: 3, carres: 2, sheetTotal: 3 });
  });

  it('counts the rides to create and the possible carrés (a weekend once, a weekday ride once)', () => {
    expect(plan.rideDates).toEqual(['2023-01-07', '2023-01-08', '2023-01-14', '2023-04-10']);
    expect(plan.newRideDates).toEqual(['2023-01-08', '2023-01-14', '2023-04-10']);
    expect(plan.possibleCarres).toBe(3); // weekends 7-8/01 and 14-15/01, Monday 10/04
  });

  it('reports what the database already holds for the year', () => {
    expect(plan.existing).toEqual({ rides: 1, ridesWithAttendance: 0, memberDates: 1 });
  });
});

describe('unresolvedRows', () => {
  it('lists the rows that match nobody and have no decision', () => {
    expect(unresolvedRows(sheet, entries()).map((r) => r.rawName)).toEqual(['Inconnu Zoe']);
    expect(unresolvedRows(sheet, entries(), { 'Inconnu Zoe': ASSIGN_SKIP })).toEqual([]);
  });
});

describe('applySeasonImport', () => {
  it('refuses, before any write, while a row has no decision', async () => {
    await expect(applySeasonImport({ sheet, events, entries: entries() })).rejects.toThrow(/sans membre ni décision/);
    expect(createCalendarEvent).not.toHaveBeenCalled();
    expect(updateLeaderboardEntry).not.toHaveBeenCalled();
  });

  it('writes the rides, the attendance and the members for the year only', async () => {
    const stats = await applySeasonImport({
      sheet,
      events,
      entries: entries(),
      assignments: { 'Inconnu Zoe': ASSIGN_CREATE },
    });

    expect(stats).toEqual({
      membersUpdated: 3,
      membersCreated: 1,
      membersSkipped: 0,
      ridesCreated: 3,
      ridesWithAttendance: 4,
    });
    expect(createLeaderboardEntry).toHaveBeenCalledWith({ name: 'Zoe Inconnu', group: 'A', rides: 0, dates: [] });
    // 07/01 already had a ride; the three other dates got one.
    expect(createCalendarEvent.mock.calls.map((c) => (c[0] as { isoDate: string }).isoDate)).toEqual([
      '2023-01-08',
      '2023-01-14',
      '2023-04-10',
    ]);

    // Alice: the 2022 date stays, her old 2023 date is replaced by the sheet's; a weekend counts once.
    const aliceUpdate = updateLeaderboardEntry.mock.calls.find((c) => c[0] === 'a')!;
    expect(aliceUpdate[1]).toEqual({
      dates: ['01/04/2022', '07/01/2023', '08/01/2023', '10/04/2023'],
      rides: 3, // the 2022 date + weekend 7-8/01 + Easter Monday
    });

    // The riders of 07/01 (the existing ride): Alice only, in her own group.
    const day = setEventAttendance.mock.calls.find((c) => c[1] === '2023-01-07')!;
    expect(day[0]).toBe('e1');
    expect(Object.values(day[2] as Record<string, { group: string }>).map((m) => m.group)).toEqual(['B']);
  });

  it('skips an ignored row', async () => {
    const stats = await applySeasonImport({
      sheet,
      events,
      entries: entries(),
      assignments: { 'Inconnu Zoe': ASSIGN_SKIP },
    });
    expect(stats.membersSkipped).toBe(1);
    expect(stats.membersCreated).toBe(0);
    expect(createLeaderboardEntry).not.toHaveBeenCalled();
  });

  it('sends a row to the member the admin picked', async () => {
    await applySeasonImport({ sheet, events, entries: entries(), assignments: { 'Inconnu Zoe': 'x' } });
    expect(updateLeaderboardEntry.mock.calls.some((c) => c[0] === 'x')).toBe(true);
  });

  it('refuses two rows on one member before any write', async () => {
    await expect(
      applySeasonImport({ sheet, events, entries: entries(), assignments: { 'Inconnu Zoe': 'a' } })
    ).rejects.toThrow(/désignent le même membre/);
    expect(updateLeaderboardEntry).not.toHaveBeenCalled();
    expect(createCalendarEvent).not.toHaveBeenCalled();
    expect(createLeaderboardEntry).not.toHaveBeenCalled();
  });

  it('writes the leaderboard only with datesOnly', async () => {
    await applySeasonImport({
      sheet,
      events,
      entries: entries(),
      assignments: { 'Inconnu Zoe': ASSIGN_SKIP },
      datesOnly: true,
    });
    expect(createCalendarEvent).not.toHaveBeenCalled();
    expect(setEventAttendance).not.toHaveBeenCalled();
    expect(updateLeaderboardEntry).toHaveBeenCalledTimes(2);
  });

  it('stops with a message when a write fails', async () => {
    updateLeaderboardEntry.mockResolvedValueOnce({ success: false, error: 'boom' });
    await expect(
      applySeasonImport({ sheet, events, entries: entries(), assignments: { 'Inconnu Zoe': ASSIGN_SKIP } })
    ).rejects.toThrow(/impossible : boom/);
  });
});

describe('applySeasonImport: wrong season', () => {
  it('writes nothing when the workbook is another season than the one asked', async () => {
    const wrongYear = parseSeasonSheet(CSV, 2024);
    await expect(
      applySeasonImport({ sheet: wrongYear, events, entries: entries(), assignments: { 'Inconnu Zoe': ASSIGN_SKIP } })
    ).rejects.toThrow(/saison 2023, pas 2024/);
    expect(createCalendarEvent).not.toHaveBeenCalled();
    expect(setEventAttendance).not.toHaveBeenCalled();
    expect(updateLeaderboardEntry).not.toHaveBeenCalled();
  });
});
