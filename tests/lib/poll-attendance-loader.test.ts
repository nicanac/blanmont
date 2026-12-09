import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getAllWeekendPolls, getPollResponses } = vi.hoisted(() => ({
  getAllWeekendPolls: vi.fn(),
  getPollResponses: vi.fn(),
}));
vi.mock('@/app/lib/firebase/polls', () => ({ getAllWeekendPolls, getPollResponses }));

import {
  memberAnsweredPollForRide,
  pollRespondentsByEvent,
  pollRespondentsForRide,
} from '@/app/lib/poll-attendance-loader';

const answer = (memberId: string, slots: string[]) => ({
  id: memberId,
  pollId: 'x',
  memberId,
  memberName: memberId,
  slots,
  updatedAt: '',
});

describe('poll respondents of the rides (server)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAllWeekendPolls.mockResolvedValue([
      { id: 'p-dec', weekendIsoDate: '2026-12-05', status: 'active' },
      { id: 'p-nov', weekendIsoDate: '2026-11-28', status: 'closed' },
      { id: 'p-old', weekendIsoDate: '2026-10-03', status: 'closed' },
    ]);
    getPollResponses.mockImplementation(async (id: string) =>
      id === 'p-nov'
        ? [answer('ana', ['samedi-matin']), answer('bob', ['dimanche-matin'])]
        : [answer('dan', ['samedi-matin'])]
    );
  });

  it('reads the respondents of a Saturday and a Sunday ride from their weekend poll', async () => {
    expect((await pollRespondentsForRide('2026-11-28')).map((r) => r.memberId)).toEqual(['ana']);
    expect((await pollRespondentsForRide('2026-11-29')).map((r) => r.memberId)).toEqual(['bob']);
    expect(await pollRespondentsForRide('2026-11-25')).toEqual([]);
    expect(await pollRespondentsForRide('2026-11-21')).toEqual([]); // weekend without poll
  });

  it('tells whether a member answered the poll of the ride weekend', async () => {
    // p-nov answers: ana (saturday), bob (sunday). An "absent" answer still counts as a vote.
    getPollResponses.mockImplementation(async (id: string) =>
      id === 'p-nov' ? [answer('ana', ['samedi-matin']), answer('zoe', [])] : []
    );
    expect(await memberAnsweredPollForRide('ana', '2026-11-28')).toBe(true);
    expect(await memberAnsweredPollForRide('ana', '2026-11-29')).toBe(true); // same weekend poll
    expect(await memberAnsweredPollForRide('zoe', '2026-11-28')).toBe(true); // absent = voted
    expect(await memberAnsweredPollForRide('bob', '2026-11-28')).toBe(false);
    expect(await memberAnsweredPollForRide('ana', '2026-12-05')).toBe(false); // other weekend, no answers
    expect(await memberAnsweredPollForRide('ana', '2026-11-25')).toBe(false); // weekday ride
    expect(await memberAnsweredPollForRide('ana', '2026-11-21')).toBe(false); // weekend without poll
    expect(await memberAnsweredPollForRide('', '2026-11-28')).toBe(false);
  });

  it('loads each poll once for the rides around today, and none for older rides', async () => {
    const byEvent = await pollRespondentsByEvent(
      [
        { id: 'sat', isoDate: '2026-11-28' },
        { id: 'sun', isoDate: '2026-11-29' },
        { id: 'wed', isoDate: '2026-12-02' },
        { id: 'next', isoDate: '2026-12-05' },
        { id: 'old', isoDate: '2026-10-03' },
      ],
      '2026-11-28'
    );

    expect(Object.fromEntries(Object.entries(byEvent).map(([id, r]) => [id, r.map((x) => x.memberId)]))).toEqual({
      sat: ['ana'],
      sun: ['bob'],
      next: ['dan'],
    });
    expect(getAllWeekendPolls).toHaveBeenCalledTimes(1);
    expect(getPollResponses.mock.calls.map(([id]) => id).sort()).toEqual(['p-dec', 'p-nov']);
  });

  it('reads the voters of the poll /sondage shows when a weekend poll was re-created', async () => {
    // The replaced poll is listed first and keeps its old votes; the new one holds the real ones.
    getAllWeekendPolls.mockResolvedValue([
      { id: 'p-replaced', weekendIsoDate: '2026-12-12', status: 'closed', createdAt: '2026-12-07T06:00:00.000Z' },
      { id: 'p-current', weekendIsoDate: '2026-12-12', status: 'active', createdAt: '2026-12-08T06:00:00.000Z' },
    ]);
    getPollResponses.mockImplementation(async (id: string) =>
      id === 'p-current'
        ? ['ana', 'bob', 'dan', 'eva'].map((m) => answer(m, ['samedi-apres-midi']))
        : [answer('ana', ['samedi-apres-midi']), answer('bob', ['samedi-apres-midi'])]
    );

    expect((await pollRespondentsForRide('2026-12-12')).map((r) => r.memberId)).toEqual(['ana', 'bob', 'dan', 'eva']);
    const byEvent = await pollRespondentsByEvent([{ id: 'sat', isoDate: '2026-12-12' }], '2026-12-09');
    expect(byEvent.sat.map((r) => r.memberId)).toEqual(['ana', 'bob', 'dan', 'eva']);
    expect(getPollResponses).not.toHaveBeenCalledWith('p-replaced');
  });
});
