import { describe, it, expect } from 'vitest';
import type { CalendarEvent, Member } from '@/app/types';
import {
  filterRoster,
  splitPickerEvents,
  tallyGroups,
} from '@/app/admin/pointage-express/lib/pointage-express';

const ev = (id: string, isoDate: string): CalendarEvent => ({ id, isoDate }) as CalendarEvent;
const m = (id: string, name: string, phone?: string): Member => ({ id, name, phone }) as Member;
const bucket = (code: string): string => (code === 'A-' ? 'A' : code);

describe('Pointage Express helpers', () => {
  it('splits the ride picker into upcoming (ascending), past (descending) and undated', () => {
    const { upcomingEvents, pastEvents, otherEvents } = splitPickerEvents(
      [ev('p1', '2026-11-01'), ev('u2', '2026-12-12'), ev('t', '2026-12-05'), ev('p2', '2026-11-20'), ev('x', '')],
      '2026-12-05'
    );
    expect(upcomingEvents.map((e) => e.id)).toEqual(['t', 'u2']);
    expect(pastEvents.map((e) => e.id)).toEqual(['p2', 'p1']);
    expect(otherEvents.map((e) => e.id)).toEqual(['x']);
  });

  it('tallies riders per canonical group, present and total, with those without a group', () => {
    const members = [m('1', 'Ana'), m('2', 'Bob'), m('3', 'Cy')];
    const groups = new Map([
      ['1', 'A-'],
      ['2', 'B'],
      ['3', ''],
    ]);
    const { present, total } = tallyGroups(members, groups, new Set(['1', '3']), bucket);
    expect(present.A).toBe(1);
    expect(present.B).toBe(0);
    expect(total).toMatchObject({ A: 1, B: 1, unassigned: 1 });
  });

  it('filters the roster by accent-free name or phone, group and status', () => {
    const members = [m('1', 'Émile Dubois', '0470'), m('2', 'Bob Martin', '0499'), m('3', 'Cy', undefined)];
    const groups = new Map([
      ['1', 'A'],
      ['2', 'B'],
      ['3', ''],
    ]);
    const base = {
      searchQuery: '',
      status: 'all' as const,
      group: 'all' as const,
      presentMemberIds: new Set(['1']),
      respondentIds: new Set(['2']),
      resolvedGroupByMemberId: groups,
      groupBucket: bucket,
    };
    const ids = (list: Member[]): string[] => list.map((x) => x.id);
    expect(ids(filterRoster(members, { ...base, searchQuery: 'emile' }))).toEqual(['1']);
    expect(ids(filterRoster(members, { ...base, searchQuery: '0499' }))).toEqual(['2']);
    expect(ids(filterRoster(members, { ...base, group: 'unassigned' }))).toEqual(['3']);
    expect(ids(filterRoster(members, { ...base, group: 'B' }))).toEqual(['2']);
    expect(ids(filterRoster(members, { ...base, status: 'present' }))).toEqual(['1']);
    expect(ids(filterRoster(members, { ...base, status: 'absent' }))).toEqual(['2', '3']);
    expect(ids(filterRoster(members, { ...base, status: 'poll' }))).toEqual(['2']);
  });
});
