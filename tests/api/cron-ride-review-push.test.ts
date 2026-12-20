import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getCalendarEvents, sendRideReviewPushes, getRideReviewSettings } = vi.hoisted(() => ({
  getCalendarEvents: vi.fn(),
  sendRideReviewPushes: vi.fn(),
  getRideReviewSettings: vi.fn(),
}));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents }));
vi.mock('@/app/lib/firebase/ride-review-settings', () => ({ getRideReviewSettings }));
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => ({}) }));
vi.mock('@/app/lib/ride-review-push', () => ({ sendRideReviewPushes }));

import { GET, POST } from '@/app/api/cron/ride-review-push/route';

const request = (headers: Record<string, string> = {}) =>
  new Request('http://localhost:3000/api/cron/ride-review-push', { headers });
const outcome = (over: Record<string, unknown> = {}) => ({
  status: 'done',
  riders: 3,
  notified: 3,
  alreadySent: 0,
  reviewed: 0,
  noDevice: 0,
  failed: 0,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  // Sunday 6 December, 17:00 UTC = 18:00 in Brussels: asks about Saturday's rides.
  vi.setSystemTime(new Date('2026-12-06T17:00:00Z'));
  getCalendarEvents.mockResolvedValue([
    { id: 'saturday-1', isoDate: '2026-12-05' },
    { id: 'saturday-2', isoDate: '2026-12-05' },
    { id: 'today', isoDate: '2026-12-06' },
    { id: 'friday', isoDate: '2026-12-04' },
  ]);
  sendRideReviewPushes.mockResolvedValue(outcome());
  getRideReviewSettings.mockResolvedValue({ closeWeekday: 4, updatedAt: '' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('GET /api/cron/ride-review-push', () => {
  it('asks about every ride of yesterday, and only those', async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(sendRideReviewPushes.mock.calls.map((c) => c[1].id)).toEqual(['saturday-1', 'saturday-2']);
    const data = await response.json();
    expect(data).toMatchObject({ success: true, date: '2026-12-05' });
    expect(data.results).toHaveLength(2);
  });

  it('passes the closing weekday set in the admin to each send', async () => {
    getRideReviewSettings.mockResolvedValue({ closeWeekday: 6, updatedAt: '' });
    await GET(request());
    expect(sendRideReviewPushes.mock.calls.map((c) => c[3])).toEqual([6, 6]);
  });

  it('follows Brussels time: just after midnight it is already the next day', async () => {
    vi.setSystemTime(new Date('2026-12-06T23:30:00Z')); // 00:30 on Monday in Brussels
    const data = await (await GET(request())).json();
    expect(data.date).toBe('2026-12-06');
    expect(sendRideReviewPushes.mock.calls.map((c) => c[1].id)).toEqual(['today']);
  });

  it('does nothing the day after a day without a ride', async () => {
    getCalendarEvents.mockResolvedValue([{ id: 'later', isoDate: '2026-12-12' }]);
    expect((await GET(request())).status).toBe(200);
    expect(sendRideReviewPushes).not.toHaveBeenCalled();
  });

  it('is fine while push is not configured or the ride has no trace', async () => {
    sendRideReviewPushes
      .mockResolvedValueOnce(outcome({ status: 'not-configured', riders: 0, notified: 0 }))
      .mockResolvedValueOnce(outcome({ status: 'no-trace', riders: 0, notified: 0 }));
    expect((await GET(request())).status).toBe(200);
  });

  it('answers 500 when a send failed, and still asks about the other rides', async () => {
    sendRideReviewPushes.mockResolvedValueOnce(outcome({ failed: 1 }));
    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(sendRideReviewPushes).toHaveBeenCalledTimes(2);
    expect((await response.json()).success).toBe(false);
  });

  it('answers 500 when the rides cannot be read', async () => {
    getCalendarEvents.mockRejectedValue(new Error('RTDB down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await GET(request());

    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe('Internal error'); // never the raw message
  });

  it('is guarded by CRON_SECRET, on GET and POST', async () => {
    vi.stubEnv('CRON_SECRET', 'super-secret-cron-key');

    expect((await GET(request())).status).toBe(401);
    expect((await POST(request())).status).toBe(401);
    expect(sendRideReviewPushes).not.toHaveBeenCalled();
    expect((await POST(request({ authorization: 'Bearer super-secret-cron-key' }))).status).toBe(200);
  });
});
