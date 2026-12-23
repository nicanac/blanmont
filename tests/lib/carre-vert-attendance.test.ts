import { describe, it, expect } from 'vitest';
import { attendanceByLeaderboardEntry, carreVertPeople, carreVertStandings } from '@/app/lib/carre-vert-attendance';
import { calculateLeaderboardFromAttendance } from '@/app/lib/carreVert';
import type { EventAttendance } from '@/app/lib/firebase/attendance';
import type { CalendarEvent } from '@/app/types';

const leaderboard = [
  { id: 'entry_benoit', name: 'Benoit Michels' },
  { id: 'entry_pascal', name: 'Pascal Jacquemin' },
  { id: 'entry_dup1', name: 'Jean Dupont' },
  { id: 'entry_dup2', name: 'jean dupont' },
];
const roster = [
  { id: 'member_benoit', name: 'Benoît Michels', firstName: 'Benoît', lastName: 'Michels' },
  { id: 'member_pascal', name: 'P. Jacquemin', firstName: 'Pascal', lastName: 'Jacquemin' },
  { id: 'member_new', name: 'Nouveau Membre' },
  { id: 'member_jean', name: 'Jean Dupont' },
];
const row = (memberId: string, name: string, group = '', markedAt = '2026-12-13T08:00:00Z') => ({
  memberId,
  name,
  group,
  markedAt,
});

describe('attendanceByLeaderboardEntry', () => {
  it('re-keys a poll pre-check stored under a /members id to the leaderboard entry (accents ignored)', () => {
    const result = attendanceByLeaderboardEntry(
      { member_benoit: row('member_benoit', 'Benoît Michels', 'A') },
      leaderboard,
      roster
    );
    expect(result).toEqual({
      entry_benoit: { name: 'Benoît Michels', group: 'A', markedAt: '2026-12-13T08:00:00Z', storedIds: ['member_benoit'] },
    });
  });

  it('matches on "first last" when the roster display name differs from the sheet', () => {
    const result = attendanceByLeaderboardEntry({ member_pascal: row('member_pascal', 'P. Jacquemin') }, leaderboard, roster);
    expect(Object.keys(result)).toEqual(['entry_pascal']);
  });

  it('keeps a sheet check-in under its leaderboard id', () => {
    const result = attendanceByLeaderboardEntry({ entry_pascal: row('entry_pascal', 'Pascal Jacquemin', 'B') }, leaderboard, roster);
    expect(result.entry_pascal.storedIds).toEqual(['entry_pascal']);
  });

  it('merges the sheet copy and the app copy of one rider: one row, both keys, sheet group, earliest time', () => {
    const result = attendanceByLeaderboardEntry(
      {
        member_benoit: row('member_benoit', 'Benoît Michels', 'BC', '2026-12-13T07:30:00Z'),
        entry_benoit: row('entry_benoit', 'Benoit Michels', 'A', '2026-12-13T09:00:00Z'),
      },
      leaderboard,
      roster
    );
    expect(Object.keys(result)).toEqual(['entry_benoit']);
    expect(result.entry_benoit).toEqual({
      name: 'Benoit Michels',
      group: 'A',
      markedAt: '2026-12-13T07:30:00Z',
      storedIds: ['member_benoit', 'entry_benoit'],
    });
  });

  it('leaves a rider with no leaderboard entry, or an ambiguous name, under the stored key', () => {
    const result = attendanceByLeaderboardEntry(
      {
        member_new: row('member_new', 'Nouveau Membre'),
        member_jean: row('member_jean', 'Jean Dupont'),
      },
      leaderboard,
      roster
    );
    expect(Object.keys(result).sort()).toEqual(['member_jean', 'member_new']);
  });

  it('answers an empty map for a ride without check-ins', () => {
    expect(attendanceByLeaderboardEntry(undefined, leaderboard, roster)).toEqual({});
  });
});

describe('carreVertStandings: the website’s ticks are the ranking', () => {
  const TODAY = '2027-01-31';
  const entries = [
    { id: 'entry_benoit', name: 'Benoit Michels', group: 'A', rides: 0, dates: [] },
    { id: 'entry_pascal', name: 'Pascal Jacquemin', group: 'B', rides: 0, dates: [] },
  ];
  const events = ['2027-01-09', '2027-01-16', '2027-01-23'].map((isoDate, i) => ({ id: `ev${i + 1}`, isoDate }) as CalendarEvent);
  const attendance: EventAttendance[] = [
    // Pointage Express and the poll pre-check: /members ids.
    { eventId: 'ev1', isoDate: '2027-01-09', members: { member_benoit: row('member_benoit', 'Benoît Michels', 'A'), member_new: row('member_new', 'Nouveau Membre', 'C') } },
    // The Carré Vert page: /leaderboard ids. Benoît is ticked on both screens.
    { eventId: 'ev2', isoDate: '2027-01-16', members: { entry_benoit: row('entry_benoit', 'Benoit Michels', 'A'), member_benoit: row('member_benoit', 'Benoît Michels', 'A') } },
    // A deleted member's old tick.
    { eventId: 'ev3', isoDate: '2027-01-23', members: { member_gone: row('member_gone', 'Ancien Membre', 'B') } },
  ];

  it('counts a tick whichever screen made it, once per rider and ride', () => {
    const standings = carreVertStandings(entries, attendance, roster, TODAY);
    const ranking = calculateLeaderboardFromAttendance(standings.entries, events, standings.allAttendance, 2027);
    expect(ranking.map((e) => [e.name, e.rides])).toEqual([
      ['Benoit Michels', 2],
      ['Nouveau Membre', 1],
      ['Pascal Jacquemin', 0],
    ]);
    expect(Object.keys(standings.allAttendance[1].members)).toEqual(['entry_benoit']);
  });

  it('gives a member who rode without a leaderboard entry a row, with the group of the tick', () => {
    const { entries: rows } = carreVertStandings(entries, attendance, roster, TODAY);
    expect(rows.find((e) => e.id === 'member_new')).toEqual({ id: 'member_new', name: 'Nouveau Membre', group: 'C', rides: 0, dates: [] });
  });

  it('gives no row to a member who never rode, nor to a deleted member', () => {
    const ids = carreVertStandings(entries, attendance, roster, TODAY).entries.map((e) => e.id);
    expect(ids).toEqual(['entry_benoit', 'entry_pascal', 'member_new']);
  });

  it('waits for the day of the ride: poll ticks on an upcoming ride do not count yet', () => {
    const stored = [{ ...entries[0], dates: ['09/01/2027', '16/01/2027'] }, entries[1]];
    const rides = (today: string): number => {
      const standings = carreVertStandings(stored, attendance, roster, today);
      return calculateLeaderboardFromAttendance(standings.entries, events, standings.allAttendance, 2027)[0].rides;
    };
    expect(rides('2027-01-08')).toBe(0);
    expect(rides('2027-01-15')).toBe(1);
    expect(rides('2027-01-16')).toBe(2);
    expect(carreVertStandings(entries, attendance, roster, '2027-01-08').entries.map((e) => e.id)).not.toContain('member_new');
  });

  it('keeps the records beside the members (poll marker, date)', () => {
    const [record] = carreVertStandings(entries, [{ ...attendance[0], pollPrefill: { at: 'x' } }], roster, TODAY).allAttendance;
    expect(record).toMatchObject({ eventId: 'ev1', isoDate: '2027-01-09', pollPrefill: { at: 'x' } });
  });
});

describe('carreVertPeople', () => {
  it('lists the entries, then the members who have none, so a newcomer can be ticked', () => {
    const people = carreVertPeople(
      [{ id: 'entry_benoit', name: 'Benoit Michels', group: 'A', rides: 3, dates: [] }],
      [roster[0], { id: 'member_new', name: 'Nouveau Membre', preferredGroup: 'BC' }]
    );
    expect(people.map((p) => [p.id, p.group])).toEqual([['entry_benoit', 'A'], ['member_new', 'BC']]);
  });
});
