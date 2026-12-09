import { describe, it, expect } from 'vitest';
import {
  calendarAttendees,
  inPollPrefillWindow,
  pollGroupCode,
  pollPrefillCandidates,
  pollKeptMembers,
  pollRespondentsForDay,
  pollWeekendFor,
  prefilledMemberIds,
} from '@/app/lib/poll-attendance';
import type { PollResponse } from '@/app/types';

const answer = (memberId: string, over: Partial<PollResponse> = {}): PollResponse => ({
  id: memberId,
  pollId: 'poll-1',
  memberId,
  memberName: memberId.toUpperCase(),
  updatedAt: '2026-11-25T10:00:00Z',
  ...over,
});

describe('poll respondents → Pointage Express', () => {
  it('finds the poll weekend of a ride: its Saturday', () => {
    expect(pollWeekendFor('2026-11-28')).toBe('2026-11-28'); // Saturday
    expect(pollWeekendFor('2026-11-29')).toBe('2026-11-28'); // Sunday
    expect(pollWeekendFor('2026-11-01')).toBe('2026-10-31'); // Sunday across a month end
    expect(pollWeekendFor('2026-11-25')).toBeNull(); // Wednesday: no poll
    expect(pollWeekendFor('not-a-date')).toBeNull();
  });

  it('reads the group answered in the poll', () => {
    expect(pollGroupCode({ groupChoice: 'Groupe BC' })).toBe('BC');
    expect(pollGroupCode({ groupChoice: 'Groupe A' })).toBe('A');
    expect(pollGroupCode({ groupChoice: 'Autre' })).toBeNull();
    expect(pollGroupCode({})).toBeNull();
  });

  it('keeps the members riding on the ride day: any Saturday slot, or Sunday morning', () => {
    const responses = [
      answer('zoe', { slots: ['samedi-matin'], groupChoice: 'Groupe A' }),
      answer('ana', { slots: ['samedi-apres-midi', 'dimanche-matin'], groupChoice: 'Groupe C' }),
      answer('bob', { slots: ['dimanche-matin'] }),
      answer('abs', { slots: [] }), // absent
      answer('old', { dayChoice: 'samedi' }), // answer saved before slots
    ];

    expect(pollRespondentsForDay(responses, '2026-11-28')).toEqual([
      { memberId: 'ana', name: 'ANA', group: 'C', slotsLabel: 'Samedi après-midi' },
      { memberId: 'old', name: 'OLD', group: null, slotsLabel: 'Samedi matin' },
      { memberId: 'zoe', name: 'ZOE', group: 'A', slotsLabel: 'Samedi matin' },
    ]);
    expect(pollRespondentsForDay(responses, '2026-11-29').map((r) => r.memberId)).toEqual(['ana', 'bob']);
    expect(pollRespondentsForDay(responses, '2026-11-25')).toEqual([]);
  });

  it('pre-checks only members not present and never pre-checked before', () => {
    const respondents = ['a', 'b', 'c', 'd'].map((memberId) => ({ memberId }));
    // b is already ticked; c was pre-checked then unticked by the captain: both stay as they are.
    expect(pollPrefillCandidates(respondents, new Set(['b']), ['c'])).toEqual(['a', 'd']);
    expect(pollPrefillCandidates(respondents, [], [])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('reads the members a pre-check ticked', () => {
    expect(prefilledMemberIds({ at: 'x', memberIds: { a: true, b: true } })).toEqual(['a', 'b']);
    expect(prefilledMemberIds({ at: 'x' })).toEqual([]);
    expect(prefilledMemberIds(null)).toEqual([]);
  });

  it('keeps the pre-checked riders that are still ticked, and nobody else', () => {
    const tick = (memberId: string) => ({ memberId, name: memberId, group: 'A', markedAt: 'x' });
    const attendance = {
      // ana: pre-checked, still ticked. bob: pre-checked then removed by an admin (marker stays).
      // cid: ticked by hand, never the poll's.
      members: { ana: tick('ana'), cid: tick('cid') },
      pollPrefill: { at: 'x', memberIds: { ana: true as const, bob: true as const } },
    };
    expect(Object.keys(pollKeptMembers(attendance))).toEqual(['ana']);
    expect(pollKeptMembers({ members: attendance.members })).toEqual({});
    expect(pollKeptMembers({ pollPrefill: attendance.pollPrefill })).toEqual({});
    expect(pollKeptMembers(null)).toEqual({});
  });

  it('loads the polls of the rides from two weeks back to a week ahead', () => {
    expect(inPollPrefillWindow('2026-11-28', '2026-11-28')).toBe(true);
    expect(inPollPrefillWindow('2026-11-14', '2026-11-28')).toBe(true);
    expect(inPollPrefillWindow('2026-11-13', '2026-11-28')).toBe(false);
    expect(inPollPrefillWindow('2026-12-05', '2026-11-28')).toBe(true);
    expect(inPollPrefillWindow('2026-12-06', '2026-11-28')).toBe(false);
    expect(inPollPrefillWindow('', '2026-11-28')).toBe(false);
  });
});

describe('riders shown in the public calendar drawer', () => {
  const member = (memberId: string, group = 'A') => ({ memberId, name: memberId.toUpperCase(), group });
  const respondent = (memberId: string, group: 'A' | 'B' | null = 'A') => ({
    memberId,
    name: memberId.toUpperCase(),
    group,
  });

  it('lists the poll respondents of a ride nobody has checked in yet', () => {
    expect(calendarAttendees(undefined, [respondent('ana'), respondent('bob', null)])).toEqual([
      { name: 'ANA', group: 'A' },
      { name: 'BOB', group: '' },
    ]);
    expect(calendarAttendees(null)).toEqual([]);
  });

  it('completes the check-in list with respondents, without duplicating a member', () => {
    const attendance = { members: { ana: member('ana', 'B') } };
    expect(calendarAttendees(attendance, [respondent('ana'), respondent('bob')])).toEqual([
      { name: 'ANA', group: 'B' },
      { name: 'BOB', group: 'A' },
    ]);
  });

  it('adds the member photo to checked-in and poll riders, leaving the others without', () => {
    const attendance = { members: { ana: member('ana', 'B') } };
    const photos = new Map([['ana', 'https://x/ana.jpg'], ['bob', 'https://x/bob.jpg']]);
    expect(calendarAttendees(attendance, [respondent('bob'), respondent('cid')], photos)).toEqual([
      { name: 'ANA', group: 'B', photoUrl: 'https://x/ana.jpg' },
      { name: 'BOB', group: 'A', photoUrl: 'https://x/bob.jpg' },
      { name: 'CID', group: 'A' },
    ]);
  });

  it('keeps the captain list as is once the ride is over and the pre-check ran', () => {
    const attendance = { members: { ana: member('ana') }, pollPrefill: { at: '2026-11-28T08:00:00Z' } };
    expect(calendarAttendees(attendance, [respondent('ana'), respondent('bob')], new Map(), true)).toEqual([
      { name: 'ANA', group: 'A' },
    ]);
  });

  it('still adds members who voted after an early pre-check of an upcoming ride', () => {
    // Pointage Express opened on Wednesday ticked the only voter so far; five more voted since.
    const attendance = {
      members: { ana: member('ana') },
      pollPrefill: { at: '2026-12-09T08:00:00Z', memberIds: { ana: true as const } },
    };
    expect(calendarAttendees(attendance, [respondent('ana'), respondent('bob'), respondent('cid')])).toEqual([
      { name: 'ANA', group: 'A' },
      { name: 'BOB', group: 'A' },
      { name: 'CID', group: 'A' },
    ]);
  });

  it('never brings back a respondent the pre-check ticked and the captain unticked', () => {
    const attendance = {
      members: { ana: member('ana') },
      pollPrefill: { at: '2026-12-12T12:30:00Z', memberIds: { ana: true as const, bob: true as const } },
    };
    expect(calendarAttendees(attendance, [respondent('ana'), respondent('bob'), respondent('cid')])).toEqual([
      { name: 'ANA', group: 'A' },
      { name: 'CID', group: 'A' },
    ]);
  });
});
