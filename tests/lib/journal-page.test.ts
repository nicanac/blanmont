import { beforeAll, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => ({ headers: null as Headers | null }));
vi.mock('next/headers', () => ({
  headers: async () => {
    if (!request.headers) throw new Error('headers() was called outside a request scope');
    return request.headers;
  },
}));

import { getActivityLogPage, recordActivity } from '@/app/lib/logging/activityLogger';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

describe('getActivityLogPage', () => {
  beforeAll(async () => {
    // 60 days: two or three monthly nodes. One event in four was reviewed.
    for (let i = 0; i < 60; i += 1) {
      await recordActivity({
        category: i % 2 ? 'navigation' : 'auth',
        action: 'test',
        title: `Événement ${i}`,
        timestampMs: NOW - i * DAY - 1000,
        timestamp: new Date(NOW - i * DAY - 1000).toISOString(),
        review: { status: i % 4 === 0 ? 'reviewed' : 'unreviewed' },
      });
    }
  });

  it('counts every event of the period, not only the page', async () => {
    const page = await getActivityLogPage({}, { sinceMs: NOW - 40 * DAY, limit: 10 });
    expect(page.logs).toHaveLength(10);
    expect(page.total).toBe(40);
    expect(page.counts).toEqual({ unreviewed: 30, reviewed: 10, flagged: 0 });
  });

  it('keeps the counts of the other statuses when one is chosen', async () => {
    const page = await getActivityLogPage(
      { reviewStatus: 'reviewed', category: 'auth' },
      { sinceMs: NOW - 40 * DAY, limit: 100 }
    );
    expect(page.total).toBe(10);
    expect(page.logs).toHaveLength(10);
    expect(page.counts).toEqual({ unreviewed: 10, reviewed: 10, flagged: 0 });
  });

  it('continues from the last row of the page before', async () => {
    const since = { sinceMs: NOW - 40 * DAY, limit: 30 };
    const first = await getActivityLogPage({}, since);
    const next = await getActivityLogPage({}, { ...since, beforeMs: first.logs.at(-1)?.timestampMs });
    const ids = new Set([...first.logs, ...next.logs].map((l) => l.id));
    expect(next.logs[0].id).toBe(first.logs.at(-1)?.id);
    expect(ids.size).toBe(40);
  });
});

describe('recordActivity in a server action', () => {
  const lastLog = async () => (await getActivityLogPage({ searchQuery: 'Connexion' }, { sinceMs: NOW - DAY, limit: 1 })).logs[0];

  it('stores the masked address, the page and the device of the request', async () => {
    request.headers = new Headers({
      'x-forwarded-for': '81.240.10.55',
      referer: 'https://club.test/login?token=abc',
      'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148',
    });
    await recordActivity({ category: 'auth', action: 'auth:login_failed', title: 'Connexion refusée' });
    const { context } = await lastLog();
    expect(context.path).toBe('/login');
    expect(context.deviceType).toBe('mobile');
    expect(context.ip).toMatch(/^81\.240\.10\.(?!55)/);
  });

  it('still records outside a request', async () => {
    request.headers = null;
    await recordActivity({ category: 'auth', action: 'auth:cron', title: 'Tâche planifiée' });
    const { logs } = await getActivityLogPage({ searchQuery: 'planifiée' }, { sinceMs: NOW - DAY, limit: 1 });
    expect(logs[0].context.path).toBe('/');
  });
});
