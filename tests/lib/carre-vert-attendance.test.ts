import { describe, it, expect } from 'vitest';
import { attendanceByLeaderboardEntry } from '@/app/lib/carre-vert-attendance';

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
