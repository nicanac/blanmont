import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  once: vi.fn(),
  set: vi.fn(),
  getActivityLogs: vi.fn(),
}));

vi.mock('@/app/lib/firebase/client', () => ({ isMockMode: false }));
vi.mock('@/app/lib/firebase/admin', () => ({
  getAdminDatabase: () => ({
    ref: () => ({ once: m.once, set: m.set }),
  }),
}));
vi.mock('@/app/lib/logging/activityLogger', () => ({
  getActivityLogs: (args: unknown) => m.getActivityLogs(args),
  getYearMonthKey: (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
}));

import {
  buildScheduledNotifications,
  listPushNotifications,
  nextMondayAtUtcHour,
  recordPushNotification,
} from '@/app/lib/push/history';

beforeEach(() => {
  vi.clearAllMocks();
  m.set.mockResolvedValue(undefined);
  m.once.mockResolvedValue({ val: () => null });
  m.getActivityLogs.mockResolvedValue([]);
});

describe('push notification history & scheduling (#515)', () => {
  it('computes the next Monday 06:00 UTC strictly in the future', () => {
    // Sunday Dec 6, 2026 -> Monday Dec 7, 2026 06:00 UTC
    expect(nextMondayAtUtcHour(new Date('2026-12-06T12:00:00Z'), 6).toISOString()).toBe('2026-12-07T06:00:00.000Z');
    // Monday Dec 7, 2026 05:30 UTC -> same day 06:00 UTC
    expect(nextMondayAtUtcHour(new Date('2026-12-07T05:30:00Z'), 6).toISOString()).toBe('2026-12-07T06:00:00.000Z');
    // Monday Dec 7, 2026 06:00 UTC -> next week Monday Dec 14, 2026 06:00 UTC
    expect(nextMondayAtUtcHour(new Date('2026-12-07T06:00:00Z'), 6).toISOString()).toBe('2026-12-14T06:00:00.000Z');
  });

  it('builds the scheduled weekly poll notification and marks it skipped when the poll already exists', () => {
    const planned = buildScheduledNotifications(
      { message: 3, sondage: 5, trace: 2 },
      new Date('2026-12-07T07:00:00Z'),
      false,
    );
    expect(planned).toHaveLength(1);
    expect(planned[0]).toMatchObject({
      topic: 'sondage',
      status: 'scheduled',
      kind: 'scheduled',
      at: '2026-12-14T06:00:00.000Z',
      recipients: 5,
      url: '/sondage',
    });

    const skipped = buildScheduledNotifications(
      { message: 3, sondage: 5, trace: 2 },
      new Date('2026-12-07T07:00:00Z'),
      true,
    );
    expect(skipped[0]).toMatchObject({
      status: 'skipped',
      body: expect.stringMatching(/existe déjà/),
    });
  });

  it('persists a sent notification record in RTDB', async () => {
    const saved = await recordPushNotification({
      topic: 'message',
      title: 'Sortie maintenue',
      body: 'Rendez-vous 9h.',
      url: '/calendrier',
      status: 'sent',
      kind: 'manual',
      at: '2026-12-07T07:10:00.000Z',
      recipients: 4,
      sent: 4,
      failed: 0,
      removed: 0,
      actor: 'Nicolas',
    });
    expect(saved.id).toMatch(/^push_/);
    expect(m.set).toHaveBeenCalledWith(expect.objectContaining({ title: 'Sortie maintenue', sent: 4 }));
  });

  it('merges stored push-notifications with older activity-log entries and deduplicates them', async () => {
    m.once.mockResolvedValue({
      val: () => ({
        p1: {
          topic: 'message',
          title: 'Message récent',
          body: 'Corps',
          url: '/calendrier',
          status: 'sent',
          kind: 'manual',
          at: '2026-12-07T07:00:00.000Z',
          recipients: 3,
          sent: 3,
          failed: 0,
          removed: 0,
          actor: 'Nicolas',
        },
      }),
    });
    m.getActivityLogs.mockResolvedValueOnce([
      // Duplicate of p1 within 1 minute -> should be skipped
      {
        id: 'dup',
        action: 'admin:push_message_sent',
        title: 'Notification envoyée : Message récent',
        timestamp: '2026-12-07T07:00:05.000Z',
        user: { userName: 'Nicolas' },
        metadata: { title: 'Message récent', body: 'Corps', url: '/calendrier', target: 'all', recipients: 3, sent: 3, failed: 0, removed: 0 },
      },
      // Older message only in activity logs -> should be included
      {
        id: 'old1',
        action: 'admin:push_message_sent',
        title: 'Notification (test) envoyée : Ancien test',
        timestamp: '2026-12-03T10:00:00.000Z',
        user: { userName: 'Julie' },
        metadata: { title: 'Ancien test', body: 'Hello', url: '/', target: 'me', recipients: 1, sent: 1, failed: 0, removed: 0 },
      },
    ]);

    const list = await listPushNotifications();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ id: 'p1', title: 'Message récent', kind: 'manual' });
    expect(list[1]).toMatchObject({ id: 'log_old1', title: 'Ancien test', kind: 'test', actor: 'Julie' });
  });
});
