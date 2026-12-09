import { describe, it, expect } from 'vitest';
import type { WeekendPoll } from '@/app/types';
import {
  addDaysIso,
  brusselsTodayIso,
  isWeekendCurrent,
  nextPollAdminHref,
  pickActivePoll,
  pickNextAvailablePoll,
  pickWeekendPoll,
  pollsReplacedBy,
} from '@/app/lib/poll-selection';

const poll = (id: string, weekendIsoDate: string, over: Partial<WeekendPoll> = {}): WeekendPoll => ({
  id,
  title: id,
  weekendIsoDate,
  status: 'active',
  createdAt: '2026-11-01T06:00:00.000Z',
  ...over,
});

describe('dates', () => {
  it('moves a calendar date across month and year ends', () => {
    expect(addDaysIso('2026-11-28', 1)).toBe('2026-11-29');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('reads today in Brussels, not in UTC', () => {
    // 23:30 UTC on 28 Nov is already 00:30 on 29 Nov in Brussels (CET).
    expect(brusselsTodayIso(new Date('2026-11-28T23:30:00Z'))).toBe('2026-11-29');
    expect(brusselsTodayIso(new Date('2026-07-10T10:00:00Z'))).toBe('2026-07-10');
  });

  it('keeps a weekend current through its Sunday, not after', () => {
    expect(isWeekendCurrent('2026-11-28', '2026-11-26')).toBe(true); // Thursday before
    expect(isWeekendCurrent('2026-11-28', '2026-11-28')).toBe(true); // Saturday
    expect(isWeekendCurrent('2026-11-28', '2026-11-29')).toBe(true); // Sunday
    expect(isWeekendCurrent('2026-11-28', '2026-11-30')).toBe(false); // Monday
  });
});

describe('pickActivePoll', () => {
  it('never falls back to a poll whose weekend is over (last week\'s voters)', () => {
    const lastWeek = poll('last-week', '2026-11-21');
    expect(pickActivePoll([lastWeek], '2026-11-30')).toBeNull();
    // The Sunday-night to Monday-morning gap before the new poll exists.
    expect(pickActivePoll([poll('w', '2026-11-28')], '2026-11-30')).toBeNull();
  });

  it('shows the weekend in progress on its Sunday', () => {
    expect(pickActivePoll([poll('w', '2026-11-28')], '2026-11-29')?.id).toBe('w');
  });

  it('prefers the nearest weekend still to come', () => {
    const polls = [poll('later', '2026-12-12'), poll('soon', '2026-12-05')];
    expect(pickActivePoll(polls, '2026-12-01')?.id).toBe('soon');
  });

  it('shows the new poll, not the older one, when two are open for the same weekend', () => {
    const polls = [
      poll('old', '2026-12-05', { createdAt: '2026-11-30T06:00:00.000Z' }),
      poll('fresh', '2026-12-05', { createdAt: '2026-12-02T09:00:00.000Z' }),
    ];
    expect(pickActivePoll(polls, '2026-12-03')?.id).toBe('fresh');
  });

  it('ignores closed and draft polls', () => {
    const polls = [poll('c', '2026-12-05', { status: 'closed' }), poll('d', '2026-12-05', { status: 'draft' })];
    expect(pickActivePoll(polls, '2026-12-01')).toBeNull();
  });
});

describe('pollsReplacedBy', () => {
  const created = { id: 'new', status: 'active' as const, weekendIsoDate: '2026-12-05' };

  it('closes the duplicate of the same weekend and the polls of finished weekends', () => {
    const polls = [
      poll('dup', '2026-12-05'),
      poll('over', '2026-11-28'),
      poll('already-closed', '2026-11-21', { status: 'closed' }),
    ];
    expect(pollsReplacedBy(polls, created, '2026-12-01')).toEqual(['dup', 'over']);
  });

  it('keeps the weekend in progress and polls prepared ahead', () => {
    const polls = [poll('this-weekend', '2026-11-28'), poll('ahead', '2026-12-12')];
    // Created on Saturday 28 Nov for the 5 Dec weekend: the current one stays open.
    expect(pollsReplacedBy(polls, created, '2026-11-28')).toEqual([]);
  });

  it('never closes the new poll itself, and a draft replaces nothing', () => {
    expect(pollsReplacedBy([poll('new', '2026-12-05')], created, '2026-12-01')).toEqual([]);
    expect(pollsReplacedBy([poll('dup', '2026-12-05')], { ...created, status: 'draft' }, '2026-12-01')).toEqual([]);
  });
});

describe('pickNextAvailablePoll & nextPollAdminHref', () => {
  it('returns the active poll when one exists', () => {
    const active = poll('active-1', '2026-12-05');
    const draft = poll('draft-1', '2026-12-05', { status: 'draft' });
    expect(pickNextAvailablePoll([draft, active], '2026-12-01')?.id).toBe('active-1');
  });

  it('falls back to the nearest upcoming draft poll when no active poll exists', () => {
    const polls = [
      poll('draft-later', '2026-12-12', { status: 'draft' }),
      poll('draft-soon', '2026-12-05', { status: 'draft' }),
      poll('closed-soon', '2026-12-05', { status: 'closed' }),
    ];
    expect(pickNextAvailablePoll(polls, '2026-12-01')?.id).toBe('draft-soon');
  });

  it('breaks ties among draft polls of the same weekend by newest createdAt', () => {
    const polls = [
      poll('draft-old', '2026-12-05', { status: 'draft', createdAt: '2026-11-30T06:00:00.000Z' }),
      poll('draft-new', '2026-12-05', { status: 'draft', createdAt: '2026-12-01T12:00:00.000Z' }),
    ];
    expect(pickNextAvailablePoll(polls, '2026-12-01')?.id).toBe('draft-new');
  });

  it('ignores past weekends and closed polls, returning null when none are available', () => {
    const polls = [
      poll('past-active', '2026-11-28', { status: 'active' }),
      poll('past-draft', '2026-11-28', { status: 'draft' }),
      poll('future-closed', '2026-12-05', { status: 'closed' }),
    ];
    expect(pickNextAvailablePoll(polls, '2026-12-01')).toBeNull();
  });

  it('builds the direct poll admin href or falls back to /admin/sondages', () => {
    expect(nextPollAdminHref(poll('p-42', '2026-12-05'))).toBe('/admin/sondages/p-42');
    expect(nextPollAdminHref(null)).toBe('/admin/sondages');
  });
});

describe('pickWeekendPoll', () => {
  it('reads the open poll of a weekend, not an older replaced one listed first', () => {
    const polls = [
      poll('old', '2026-12-12', { status: 'closed', createdAt: '2026-12-07T06:00:00.000Z' }),
      poll('new', '2026-12-12', { createdAt: '2026-12-08T18:00:00.000Z' }),
      poll('other', '2026-12-05'),
    ];
    expect(pickWeekendPoll(polls, '2026-12-12')?.id).toBe('new');
  });

  it('keeps the newest poll once the weekend is over and every poll is closed', () => {
    const polls = [
      poll('first', '2026-11-28', { status: 'closed', createdAt: '2026-11-23T06:00:00.000Z' }),
      poll('second', '2026-11-28', { status: 'closed', createdAt: '2026-11-24T06:00:00.000Z' }),
    ];
    expect(pickWeekendPoll(polls, '2026-11-28')?.id).toBe('second');
  });

  it('skips drafts and answers null for a weekend without a poll', () => {
    const polls = [
      poll('live', '2026-12-12', { createdAt: '2026-12-07T06:00:00.000Z' }),
      poll('draft', '2026-12-12', { status: 'draft', createdAt: '2026-12-09T06:00:00.000Z' }),
    ];
    expect(pickWeekendPoll(polls, '2026-12-12')?.id).toBe('live');
    expect(pickWeekendPoll([poll('d', '2026-12-19', { status: 'draft' })], '2026-12-19')).toBeNull();
    expect(pickWeekendPoll(polls, '2026-12-19')).toBeNull();
  });
});
