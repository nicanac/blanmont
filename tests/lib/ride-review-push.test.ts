import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  pollRespondentsForRide: vi.fn(),
  rideReviewTraces: vi.fn(),
  sendPushToMember: vi.fn(),
  recordPushNotification: vi.fn(),
  vapidServerConfig: vi.fn(),
}));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide: m.pollRespondentsForRide }));
vi.mock('@/app/lib/ride-review-loader', () => ({ rideReviewTraces: m.rideReviewTraces }));
vi.mock('@/app/lib/push/send', () => ({ sendPushToMember: m.sendPushToMember }));
vi.mock('@/app/lib/push/history', () => ({ recordPushNotification: m.recordPushNotification }));
vi.mock('@/app/lib/push/config', () => ({ vapidServerConfig: m.vapidServerConfig }));

import { sendRideReviewPushes } from '@/app/lib/ride-review-push';

/** In-memory RTDB: `ref(path)` with once / transaction / set / remove. */
function fakeDb(initial: Record<string, unknown>) {
  const data = new Map(Object.entries(initial));
  const childrenOf = (path: string) => {
    const prefix = `${path}/`;
    const entries = [...data.entries()].filter(([k]) => k.startsWith(prefix));
    if (entries.length === 0) return null;
    return Object.fromEntries(entries.map(([k, v]) => [k.slice(prefix.length), v]));
  };
  const ref = vi.fn((path: string) => ({
    once: vi.fn(async () => ({ val: () => (data.has(path) ? data.get(path) : childrenOf(path)) })),
    transaction: vi.fn(async (update: (current: unknown) => unknown) => {
      const next = update(data.get(path) ?? null);
      if (next === undefined) return { committed: false, snapshot: { val: () => data.get(path) } };
      data.set(path, next);
      return { committed: true, snapshot: { val: () => next } };
    }),
    set: vi.fn(async (value: unknown) => void data.set(path, value)),
    remove: vi.fn(async () => void data.delete(path)),
  }));
  return { db: { ref } as never, ref, data };
}

const event = {
  id: 'ride-1',
  isoDate: '2026-12-05',
  location: 'Blanmont',
  traceId: 't1',
  gpxUrl: 'https://example.org/t1.gpx',
};
const trace = (traceId: string, existing: unknown = null) => ({ traceId, name: `Boucle ${traceId}`, existing });
const ok = { recipients: 1, sent: 1, removed: 0, failed: 0 };
const now = new Date('2026-12-06T17:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  m.vapidServerConfig.mockReturnValue({ subject: 's', publicKey: 'p', privateKey: 'k' });
  m.pollRespondentsForRide.mockResolvedValue([]);
  m.rideReviewTraces.mockResolvedValue([trace('t1')]);
  m.sendPushToMember.mockResolvedValue(ok);
  m.recordPushNotification.mockResolvedValue({});
});

describe('sendRideReviewPushes', () => {
  it('pushes to the member a /leaderboard check-in (sheet sync) stands for, not to the entry id', async () => {
    const { db } = fakeDb({
      'attendance/ride-1': {
        members: { entry_1: { memberId: 'entry_1', name: 'Ana Dubois' } },
        pollPrefill: { at: 't', by: 'Capitaine', memberIds: {} },
      },
      members: { 'member_ana': { id: 'member_ana', name: 'Ana Dubois' } },
    });

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome).toMatchObject({ riders: 1, notified: 1 });
    expect(m.sendPushToMember.mock.calls.map((c) => c[2])).toEqual(['member_ana']);
  });

  it('asks the checked-in riders and, before the poll pre-check, the « présent » poll answers', async () => {
    const { db, data } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    m.pollRespondentsForRide.mockResolvedValue([{ memberId: 'b' }, { memberId: 'c' }]);

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome).toMatchObject({ status: 'done', riders: 3, notified: 3 });
    expect(m.sendPushToMember.mock.calls.map((c) => c[2]).sort()).toEqual(['a', 'b', 'c']);
    expect(m.pollRespondentsForRide).toHaveBeenCalledWith('2026-12-05');
    expect(m.sendPushToMember).toHaveBeenCalledWith(
      'avis',
      {
        title: 'Comment était le parcours de samedi ?',
        body: expect.stringContaining('« Boucle t1 »'),
        url: '/traces/t1#feedback-form',
      },
      'a',
      // Waits on a phone that is off until Thursday 10 December, 24:00 in Brussels.
      { ttlSeconds: (Date.parse('2026-12-10T23:00:00Z') - now.getTime()) / 1000 }
    );
    expect(data.get('ride-review-push/ride-1/a')).toEqual({ at: now.toISOString(), devices: 1 });
  });

  it('leaves out poll answers once the captain ran the pre-check (the check-in list is final)', async () => {
    const { db } = fakeDb({
      'attendance/ride-1': { members: { a: {} }, pollPrefill: { at: 'x', memberIds: ['a', 'c'] } },
    });
    m.pollRespondentsForRide.mockResolvedValue([{ memberId: 'c' }]);

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome.riders).toBe(1);
    expect(m.sendPushToMember.mock.calls.map((c) => c[2])).toEqual(['a']);
  });

  it('skips a rider who already reviewed every trace of the ride', async () => {
    const { db, data } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    m.rideReviewTraces.mockImplementation(async (_e: unknown, memberId: string) =>
      memberId === 'a' ? [trace('t1', { rating: 4 })] : [trace('t1')]
    );

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome).toMatchObject({ riders: 2, reviewed: 1, notified: 1 });
    expect(m.sendPushToMember.mock.calls.map((c) => c[2])).toEqual(['b']);
    expect(data.has('ride-review-push/ride-1/a')).toBe(false);
  });

  it('asks only about the traces left, and opens the home page when several are', async () => {
    const { db } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    m.rideReviewTraces.mockImplementation(async (_e: unknown, memberId: string) =>
      memberId === 'a' ? [trace('t1', { rating: 5 }), trace('t2')] : [trace('t1'), trace('t2')]
    );

    await sendRideReviewPushes(db, event, now);

    const byMember = Object.fromEntries(m.sendPushToMember.mock.calls.map((c) => [c[2], c[1].url]));
    expect(byMember).toEqual({ a: '/traces/t2#feedback-form', b: '/' });
  });

  it('never sends twice for the same ride and member', async () => {
    const { db } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    const first = await sendRideReviewPushes(db, event, now);
    const second = await sendRideReviewPushes(db, event, now);

    expect(first.notified).toBe(2);
    expect(second).toMatchObject({ riders: 2, alreadySent: 2, notified: 0 });
    expect(m.sendPushToMember).toHaveBeenCalledTimes(2);
    expect(m.recordPushNotification).toHaveBeenCalledTimes(1);
  });

  it('does not send when another run claimed the member in the meantime', async () => {
    const { db, data } = fakeDb({ 'attendance/ride-1': { members: { a: {} } } });
    m.rideReviewTraces.mockImplementation(async () => {
      data.set('ride-review-push/ride-1/a', { at: 'other run' });
      return [trace('t1')];
    });

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome.alreadySent).toBe(1);
    expect(m.sendPushToMember).not.toHaveBeenCalled();
  });

  it('marks a rider without a device so a later run does not try again', async () => {
    const { db, data } = fakeDb({ 'attendance/ride-1': { members: { a: {} } } });
    m.sendPushToMember.mockResolvedValue({ recipients: 0, sent: 0, removed: 0, failed: 0 });

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome).toMatchObject({ noDevice: 1, notified: 0 });
    expect(data.get('ride-review-push/ride-1/a')).toEqual({ at: now.toISOString(), devices: 0 });
    expect(m.recordPushNotification).not.toHaveBeenCalled();
  });

  it('gives the claim back when every device failed, so the next run retries', async () => {
    const { db, data } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    m.sendPushToMember.mockImplementation(async (_t: unknown, _m: unknown, memberId: string) => {
      if (memberId === 'a') return { recipients: 2, sent: 0, removed: 0, failed: 2 };
      throw new Error('push service down');
    });

    const outcome = await sendRideReviewPushes(db, event, now);

    expect(outcome.failed).toBe(2);
    expect(data.has('ride-review-push/ride-1/a')).toBe(false);
    expect(data.has('ride-review-push/ride-1/b')).toBe(false);
    expect(m.recordPushNotification).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed', failed: 2 }));
  });

  it('records one history line per ride with the device totals', async () => {
    const { db } = fakeDb({ 'attendance/ride-1': { members: { a: {}, b: {} } } });
    m.sendPushToMember
      .mockResolvedValueOnce({ recipients: 2, sent: 2, removed: 0, failed: 0 })
      .mockResolvedValueOnce({ recipients: 2, sent: 1, removed: 1, failed: 0 });

    await sendRideReviewPushes(db, event, now);

    expect(m.recordPushNotification).toHaveBeenCalledTimes(1);
    expect(m.recordPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'avis',
        kind: 'auto',
        status: 'sent',
        title: 'Comment était le parcours de samedi ?',
        body: 'Sortie du samedi 5 décembre · Blanmont : 2 membres invités à noter le parcours.',
        recipients: 4,
        sent: 3,
        removed: 1,
      })
    );
  });

  it('does nothing for a ride without a catalog trace', async () => {
    const { db } = fakeDb({ 'attendance/ride-1': { members: { a: {} } } });
    const outcome = await sendRideReviewPushes(db, { ...event, traceId: undefined, gpxUrl: undefined }, now);
    expect(outcome.status).toBe('no-trace');
    expect(m.sendPushToMember).not.toHaveBeenCalled();
  });

  it('reads and writes nothing while push is not configured', async () => {
    m.vapidServerConfig.mockReturnValue(null);
    const { db, ref } = fakeDb({ 'attendance/ride-1': { members: { a: {} } } });
    const outcome = await sendRideReviewPushes(db, event, now);
    expect(outcome.status).toBe('not-configured');
    expect(ref).not.toHaveBeenCalled();
  });

  it('does nothing when nobody rode it', async () => {
    const { db } = fakeDb({});
    expect(await sendRideReviewPushes(db, event, now)).toMatchObject({ riders: 0, notified: 0 });
    expect(m.sendPushToMember).not.toHaveBeenCalled();
  });
});
