import { describe, it, expect } from 'vitest';
import { ALL_GROUPS, filterByGroup, groupFilterOptions, resolveGroupKey } from '@/app/leaderboard/group-filter';
import { DEFAULT_GROUP_SETTINGS, type GroupSettings } from '@/app/constants/groups';

const merged: GroupSettings = {
  groups: [
    { code: 'A', label: 'GR1', aliases: ['A-'] },
    { code: 'B', label: 'GR2' },
    { code: 'VTT', label: 'VTT', aliases: ['V'] },
  ],
};

const entries = [
  { id: '1', group: 'B', rides: 78 },
  { id: '2', group: 'A-', rides: 49 },
  { id: '3', group: 'V', rides: 48 },
  { id: '4', group: 'A', rides: 46 },
  { id: '5', group: '', rides: 30 },
  { id: '6', group: 'club ?', rides: 12 },
  { id: '7', group: 'B', rides: 0 },
];

describe('groupFilterOptions', () => {
  it('lists the configured groups with ranked riders, in admin order, merged codes together', () => {
    expect(groupFilterOptions(entries, merged)).toEqual([
      { key: 'A', count: 2 },
      { key: 'B', count: 1 },
      { key: 'VTT', count: 1 },
    ]);
  });

  it('leaves out groups nobody rode for and codes no admin configured', () => {
    expect(groupFilterOptions(entries, DEFAULT_GROUP_SETTINGS).map((o) => o.key)).toEqual(['A', 'A-', 'B']);
  });
});

describe('filterByGroup', () => {
  it('keeps the riders of the group, merged codes included, in their order', () => {
    expect(filterByGroup(entries, 'A', merged).map((e) => e.id)).toEqual(['2', '4']);
    expect(filterByGroup(entries, 'VTT', merged).map((e) => e.id)).toEqual(['3']);
  });

  it('keeps everybody for « Tous »', () => {
    expect(filterByGroup(entries, ALL_GROUPS, merged)).toHaveLength(entries.length);
  });
});

describe('resolveGroupKey', () => {
  const options = groupFilterOptions(entries, merged);
  it('matches the URL value case-insensitively', () => {
    expect(resolveGroupKey('vtt', options)).toBe('VTT');
  });
  it('falls back to every rider for a missing or unknown group', () => {
    expect(resolveGroupKey(undefined, options)).toBe(ALL_GROUPS);
    expect(resolveGroupKey('C', options)).toBe(ALL_GROUPS);
  });
});
