import { describe, expect, it } from 'vitest';
import {
  auditPeriodStart,
  computeActivityAnalytics,
  computeAuditReport,
  isSecurityAlert,
} from '@/app/lib/logging/activity-report';
import type { ActivityLog } from '@/app/types/logging';

const NOW = Date.parse('2026-12-23T12:00:00Z');

const log = (timestamp: string, over: Partial<ActivityLog> = {}): ActivityLog => ({
  id: `log_${timestamp}`,
  timestamp,
  timestampMs: Date.parse(timestamp),
  yearMonth: timestamp.slice(0, 7),
  category: 'navigation',
  action: 'page:view',
  title: 'Visite',
  severity: 'info',
  user: { isAuthenticated: false, visitorId: 'v1' },
  context: { path: '/' },
  ...over,
});

describe('isSecurityAlert', () => {
  it('counts blocked accesses and errors, not warnings', () => {
    expect(isSecurityAlert({ category: 'security', severity: 'security' })).toBe(true);
    expect(isSecurityAlert({ category: 'auth', severity: 'error' })).toBe(true);
    expect(isSecurityAlert({ category: 'admin', severity: 'warn' })).toBe(false);
    // A page that broke is the « Technique » category's business, not an attack.
    expect(isSecurityAlert({ category: 'technical', severity: 'error' })).toBe(false);
  });
});

describe('auditPeriodStart', () => {
  it('goes back the days of the period, or to the first of the month', () => {
    expect(new Date(auditPeriodStart('7d', NOW)).toISOString()).toBe('2026-12-16T12:00:00.000Z');
    expect(new Date(auditPeriodStart('quarter', NOW)).toISOString()).toBe('2026-09-24T12:00:00.000Z');
    expect(new Date(auditPeriodStart('month', NOW)).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
});

describe('computeAuditReport', () => {
  it('counts people once and events by kind', () => {
    const member = { isAuthenticated: true, userId: 'm1' };
    const report = computeAuditReport([
      log('2026-12-20T10:00:00Z'),
      log('2026-12-05T10:00:00Z'),
      log('2026-12-21T10:00:00Z', { user: member, action: 'traces:gpx_download' }),
      log('2026-12-22T10:00:00Z', { user: member, category: 'participation', review: { status: 'reviewed' } }),
      log('2026-12-22T11:00:00Z', { category: 'security', severity: 'security', review: { status: 'flagged' } }),
    ]);
    expect(report).toEqual({
      totalLogs: 5,
      uniqueVisitors: 1,
      activeMembers: 1,
      gpxDownloads: 1,
      rideParticipations: 1,
      adminMutations: 0,
      securityAlerts: 1,
      reviewedCount: 1,
      flaggedCount: 1,
      moderationRate: 20,
      oldestEvent: '2026-12-05T10:00:00Z',
    });
  });

  it('is empty, not broken, without events', () => {
    expect(computeAuditReport([])).toMatchObject({ totalLogs: 0, moderationRate: 0, oldestEvent: null });
  });
});

describe('computeActivityAnalytics', () => {
  it('covers 14 Brussels days in every figure, so the total matches the bars', () => {
    const data = computeActivityAnalytics(
      [
        log('2026-12-09T22:30:00Z'), // 9 December in Brussels: the day before the window
        log('2026-12-09T23:30:00Z'), // 10 December 00:30: the first day of the window
        log('2026-12-22T10:00:00Z', { action: 'traces:gpx_download', metadata: { traceName: 'Namur' } }),
      ],
      new Date(NOW)
    );
    expect(data.daily).toHaveLength(14);
    expect(data.daily[0]).toEqual({ date: '2026-12-10', count: 1 });
    expect(data.total).toBe(2);
    expect(data.daily.reduce((n, d) => n + d.count, 0)).toBe(2);
    expect(data.weekHours.flat().reduce((n, c) => n + c, 0)).toBe(2);
    expect(data.byCategory.navigation).toBe(2);
    expect(data.topDownloads).toEqual([{ title: 'Namur', count: 1 }]);
  });

  it('lists a visited route sheet as a visit, not as a download', () => {
    const visit = log('2026-12-22T10:00:00Z', { title: 'Visite de page : Boucle GPX de Namur', context: { path: '/traces/namur' } });
    const data = computeActivityAnalytics([visit], new Date(NOW));
    expect(data.topDownloads).toEqual([]);
    expect(data.topVisits).toEqual([{ title: 'Boucle GPX de Namur', count: 1 }]);
    expect(computeAuditReport([visit]).gpxDownloads).toBe(0);
  });
});
