import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getCalendarEvents, sendEventEndMail } = vi.hoisted(() => ({
  getCalendarEvents: vi.fn(),
  sendEventEndMail: vi.fn(),
}));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents }));
vi.mock('@/app/lib/firebase/admin', () => ({ getAdminDatabase: () => ({}) }));
vi.mock('@/app/lib/event-end-mail-server', () => ({ sendEventEndMail }));

import { GET } from '@/app/api/cron/event-end-mail/route';
import { getBrusselsTodayIso } from '@/app/utils/date';

const request = (headers: Record<string, string> = {}) =>
  new Request('http://localhost:3000/api/cron/event-end-mail', { headers });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  // 18:00 UTC on 5 December = 19:00 in Brussels.
  vi.setSystemTime(new Date('2026-12-05T18:00:00Z'));
  getCalendarEvents.mockResolvedValue([
    { id: 'today-1', isoDate: '2026-12-05' },
    { id: 'today-2', isoDate: '2026-12-05' },
    { id: 'tomorrow', isoDate: '2026-12-06' },
    { id: 'yesterday', isoDate: '2026-12-04' },
    { id: 'two-days-ago', isoDate: '2026-12-03' },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('getBrusselsTodayIso', () => {
  it('follows Brussels, not the server (UTC)', () => {
    expect(getBrusselsTodayIso(new Date('2026-12-05T23:30:00Z'))).toBe('2026-12-06'); // 00:30 CET
    expect(getBrusselsTodayIso(new Date('2026-07-05T22:30:00Z'))).toBe('2026-07-06'); // 00:30 CEST
    expect(getBrusselsTodayIso(new Date('2026-12-05T18:00:00Z'))).toBe('2026-12-05');
  });
});

describe('GET /api/cron/event-end-mail', () => {
  it('mails each ride of the day, and tries again those of yesterday (the send itself skips a ride already mailed)', async () => {
    sendEventEndMail.mockResolvedValue({ status: 'sent', recipients: 3, riders: 12, missing: 1 });
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(sendEventEndMail.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['today-1', { by: 'cron' }],
      ['today-2', { by: 'cron' }],
      ['yesterday', { by: 'cron' }],
    ]);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.date).toBe('2026-12-05');
    expect(data.results).toHaveLength(3);
  });

  it('is fine when the rides were already mailed or have nothing to check', async () => {
    sendEventEndMail
      .mockResolvedValueOnce({ status: 'already-sent', at: '2026-12-05T12:00:00Z' })
      .mockResolvedValueOnce({ status: 'nothing-to-check' });
    expect((await GET(request())).status).toBe(200);
  });

  it('does nothing on a day without a ride', async () => {
    getCalendarEvents.mockResolvedValue([{ id: 'later', isoDate: '2026-12-12' }]);
    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(sendEventEndMail).not.toHaveBeenCalled();
  });

  it('answers 503 while the mail setup is missing, so the cron shows red', async () => {
    sendEventEndMail.mockResolvedValue({ status: 'not-configured' });
    const response = await GET(request());

    expect(response.status).toBe(503);
    expect((await response.json()).success).toBe(false);
  });

  it('answers 500 when a send failed, and still tries the other rides', async () => {
    sendEventEndMail
      .mockResolvedValueOnce({ status: 'failed', error: 'down' })
      .mockResolvedValueOnce({ status: 'sent', recipients: 1, riders: 1, missing: 0 })
      .mockResolvedValueOnce({ status: 'already-sent', at: '2026-12-04T18:00:00Z' });
    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(sendEventEndMail).toHaveBeenCalledTimes(3);
  });

  it('answers 500 when the rides cannot be read', async () => {
    getCalendarEvents.mockRejectedValue(new Error('RTDB down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await GET(request());

    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe('Internal error'); // never the raw message
  });

  it('is guarded by CRON_SECRET', async () => {
    vi.stubEnv('CRON_SECRET', 'super-secret-cron-key');
    sendEventEndMail.mockResolvedValue({ status: 'nothing-to-check' });

    expect((await GET(request())).status).toBe(401);
    expect(sendEventEndMail).not.toHaveBeenCalled();
    expect((await GET(request({ authorization: 'Bearer super-secret-cron-key' }))).status).toBe(200);
  });
});
