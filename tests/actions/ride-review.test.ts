import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSessionUser, getCalendarEvents, rideReviewTraces, cookieGet, cookieSet } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getCalendarEvents: vi.fn(),
  rideReviewTraces: vi.fn(),
  cookieGet: vi.fn(),
  cookieSet: vi.fn(),
}));

vi.mock('@/app/lib/auth/session', () => ({ getSessionUser }));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents }));
vi.mock('@/app/lib/ride-review-loader', () => ({ rideReviewTraces }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: cookieGet, set: cookieSet }),
}));

import { getRideTraceReviewsAction, skipRideReviewAction } from '@/app/actions/ride-review';
import { RIDE_REVIEW_SKIP_COOKIE } from '@/app/lib/ride-review';

describe('getRideTraceReviewsAction (calendar drawer)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('is empty for a visitor, without reading the calendar', async () => {
    getSessionUser.mockResolvedValue(null);
    expect(await getRideTraceReviewsAction('e1')).toEqual([]);
    expect(getCalendarEvents).not.toHaveBeenCalled();
  });

  it('is empty without an event id', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    expect(await getRideTraceReviewsAction('')).toEqual([]);
    expect(getCalendarEvents).not.toHaveBeenCalled();
  });

  it('is empty for an unknown event', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    getCalendarEvents.mockResolvedValue([{ id: 'other' }]);
    expect(await getRideTraceReviewsAction('e1')).toEqual([]);
    expect(rideReviewTraces).not.toHaveBeenCalled();
  });

  it('loads the traces of the event for the session member only', async () => {
    const ev = { id: 'e1', traceId: 't1' };
    const traces = [{ traceId: 't1', name: 'Hesbaye', existing: null }];
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    getCalendarEvents.mockResolvedValue([{ id: 'x' }, ev]);
    rideReviewTraces.mockResolvedValue(traces);
    expect(await getRideTraceReviewsAction('e1')).toBe(traces);
    expect(rideReviewTraces).toHaveBeenCalledWith(ev, 'm-ana');
  });

  it('falls back to [] when the read fails', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    getCalendarEvents.mockRejectedValue(new Error('RTDB down'));
    expect(await getRideTraceReviewsAction('e1')).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });
});

describe('skipRideReviewAction ("Pas cette fois")', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookieGet.mockReturnValue(undefined);
  });

  it('does nothing for a visitor or an empty key', async () => {
    getSessionUser.mockResolvedValue(null);
    await skipRideReviewAction('kudos:e1');
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    await skipRideReviewAction('');
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('writes the skip cookie with the question passed', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    await skipRideReviewAction('kudos:e1');
    expect(cookieGet).toHaveBeenCalledWith(RIDE_REVIEW_SKIP_COOKIE);
    expect(cookieSet).toHaveBeenCalledTimes(1);
    const [name, value, options] = cookieSet.mock.calls[0];
    expect(name).toBe(RIDE_REVIEW_SKIP_COOKIE);
    expect(value).toBe('kudos:e1');
    expect(options).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 21,
    });
  });

  it('puts the new question first, keeps the previous ones, without duplicates', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    cookieGet.mockReturnValue({ value: 'trace:e1:t1,kudos:e1,kudos:e-old' });
    await skipRideReviewAction('kudos:e1');
    expect(cookieSet.mock.calls[0][1]).toBe('kudos:e1,trace:e1:t1,kudos:e-old');
  });

  it('drops junk from the existing cookie and caps the list at 20', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    const old = Array.from({ length: 24 }, (_, i) => `kudos:e${i}`);
    cookieGet.mockReturnValue({ value: `<bad>,e-old-ride,${old.join(',')}` });
    await skipRideReviewAction('kudos:new');
    const keys = (cookieSet.mock.calls[0][1] as string).split(',');
    expect(keys).toHaveLength(20);
    expect(keys[0]).toBe('kudos:new');
    expect(keys).not.toContain('<bad>');
    expect(keys).not.toContain('e-old-ride');
  });

  it('never writes a key that is not a question key into the cookie', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-ana' });
    await skipRideReviewAction('kudos:a,b;c');
    const value = (cookieSet.mock.calls[0]?.[1] as string | undefined) ?? '';
    expect(value).not.toMatch(/[;<>]/);
    // Split on the comma: only the well-formed part survives.
    expect(value).toBe('kudos:a');
  });
});
