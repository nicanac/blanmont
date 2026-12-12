import { beforeEach, describe, expect, it, vi } from 'vitest';

const { isMock, set, once, refFn } = vi.hoisted(() => ({
  isMock: { value: false },
  set: vi.fn(),
  once: vi.fn(),
  refFn: vi.fn(),
}));

vi.mock('@/app/lib/firebase/client', () => ({
  get isMockMode() {
    return isMock.value;
  },
}));
vi.mock('@/app/lib/firebase/admin', () => ({
  getAdminDatabase: () => ({ ref: refFn }),
}));

import { getRideKudos, setRideKudosVote } from '@/app/lib/firebase/ride-kudos';

describe('ride-kudos store (Admin SDK)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMock.value = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    refFn.mockReturnValue({ once, set });
  });

  it('reads the votes of a ride and drops junk', async () => {
    once.mockResolvedValue({
      val: () => ({
        'm-ana': { nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['relais', 'x'], note: ' Top ', createdAt: 'c' },
        'm-junk': { reasons: [] },
        'm-str': 'nope',
      }),
    });
    expect(await getRideKudos('e1')).toEqual([
      { voterId: 'm-ana', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['relais'], note: 'Top', createdAt: 'c' },
    ]);
    expect(refFn).toHaveBeenCalledWith('ride-kudos/e1');
  });

  it('is [] on a failed read or without an event id', async () => {
    once.mockRejectedValue(new Error('down'));
    expect(await getRideKudos('e1')).toEqual([]);
    expect(await getRideKudos('')).toEqual([]);
  });

  it('keeps the first createdAt when a vote changes, and never writes an empty note', async () => {
    once.mockResolvedValue({
      val: () => ({ nomineeId: 'm-zoe', nomineeName: 'Zoé', reasons: [], createdAt: '2026-12-06T08:00:00.000Z' }),
    });
    const now = new Date('2026-12-07T10:00:00.000Z');
    const saved = await setRideKudosVote(
      'e1',
      { voterId: 'm-ana', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['allure'], note: '  ' },
      now
    );
    expect(refFn).toHaveBeenCalledWith('ride-kudos/e1/m-ana');
    expect(saved).toEqual({
      voterId: 'm-ana',
      nomineeId: 'm-bob',
      nomineeName: 'Bob',
      reasons: ['allure'],
      createdAt: '2026-12-06T08:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    });
    expect(set).toHaveBeenCalledWith(saved);
  });

  it('keeps votes in memory in mock mode', async () => {
    isMock.value = true;
    await setRideKudosVote('mock-e', { voterId: 'm1', nomineeId: 'm2', nomineeName: 'Bob', reasons: [] });
    expect((await getRideKudos('mock-e')).map((v) => v.nomineeId)).toEqual(['m2']);
    expect(refFn).not.toHaveBeenCalled();
  });
});
