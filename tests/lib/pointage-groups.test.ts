import { describe, it, expect } from 'vitest';
import {
  buildLeaderboardGroupMap,
  cleanGroupCode,
  normalizeMemberLookupName,
  resolveMemberGroupCode,
} from '@/app/lib/pointage-groups';

describe('pointage-groups helpers', () => {
  describe('normalizeMemberLookupName', () => {
    it('strips accents, trims, collapses whitespace and lowercases', () => {
      expect(normalizeMemberLookupName('  Jérôme   Galle  ')).toBe('jerome galle');
      expect(normalizeMemberLookupName('NICOLAS BRUYÈRE')).toBe('nicolas bruyere');
      expect(normalizeMemberLookupName(null)).toBe('');
      expect(normalizeMemberLookupName(undefined)).toBe('');
    });
  });

  describe('cleanGroupCode', () => {
    it('returns trimmed codes and drops blanks or ALL placeholders', () => {
      expect(cleanGroupCode(' A- ')).toBe('A-');
      expect(cleanGroupCode('BC')).toBe('BC');
      expect(cleanGroupCode('')).toBe('');
      expect(cleanGroupCode('   ')).toBe('');
      expect(cleanGroupCode('ALL')).toBe('');
      expect(cleanGroupCode('all')).toBe('');
      expect(cleanGroupCode(null)).toBe('');
    });
  });

  describe('buildLeaderboardGroupMap', () => {
    it('matches by exact id first, then accent-folded name and firstName/lastName permutations', () => {
      const members = [
        { id: 'entry_1', name: 'Adrien Delforge' },
        { id: 'mem_jerome', name: 'Jérôme Galle' },
        { id: 'mem_parts', name: 'Wrong Display', firstName: 'Sébastien', lastName: 'Baeyens' },
        { id: 'mem_rev', name: 'Reversed Display', firstName: 'Christian', lastName: 'Marquigny' },
        { id: 'mem_none', name: 'Inconnu' },
      ];
      const leaderboard = [
        { id: 'entry_1', name: 'Someone Else', group: 'A', rides: 5 },
        { id: 'entry_2', name: 'Jerome Galle', group: 'A-', rides: 10 },
        { id: 'entry_3', name: 'Sebastien Baeyens', group: 'BC', rides: 8 },
        { id: 'entry_4', name: 'Marquigny Christian', group: 'C', rides: 4 },
        { id: 'entry_all', name: 'Inconnu', group: 'All', rides: 3 },
      ];

      expect(buildLeaderboardGroupMap(members, leaderboard)).toEqual({
        entry_1: 'A',
        mem_jerome: 'A-',
        mem_parts: 'BC',
        mem_rev: 'C',
      });
    });

    it('prefers the leaderboard entry with more rides when normalized names collide', () => {
      const members = [{ id: 'm1', name: 'Nicolas Bruyère' }];
      const leaderboard = [
        { id: 'old', name: 'Nicolas Bruyere', group: 'B', rides: 1 },
        { id: 'active', name: 'Nicolas Bruyère', group: 'A', rides: 18 },
      ];

      expect(buildLeaderboardGroupMap(members, leaderboard)).toEqual({ m1: 'A' });
    });
  });

  describe('resolveMemberGroupCode', () => {
    it('resolves strictly in order: attendance > poll > preferredGroup > leaderboard > empty', () => {
      expect(
        resolveMemberGroupCode({
          attendanceGroup: 'C',
          pollGroup: 'B',
          preferredGroup: 'A',
          leaderboardGroup: 'VTT',
        })
      ).toBe('C');

      expect(
        resolveMemberGroupCode({
          attendanceGroup: '',
          pollGroup: 'A',
          preferredGroup: 'B',
          leaderboardGroup: 'C',
        })
      ).toBe('A');

      expect(
        resolveMemberGroupCode({
          attendanceGroup: 'All',
          pollGroup: null,
          preferredGroup: 'BC',
          leaderboardGroup: 'A',
        })
      ).toBe('BC');

      expect(
        resolveMemberGroupCode({
          attendanceGroup: undefined,
          pollGroup: null,
          preferredGroup: undefined,
          leaderboardGroup: 'A-',
        })
      ).toBe('A-');

      expect(
        resolveMemberGroupCode({
          attendanceGroup: '',
          pollGroup: null,
          preferredGroup: undefined,
          leaderboardGroup: 'ALL',
        })
      ).toBe('');
    });
  });
});
