/**
 * Figures of the activity journal (/admin/logs): one definition of an alert, the committee's audit
 * report and the « Analyse » charts. Pure functions, computed on the server from every event of the
 * period: the page itself only holds the latest events, so it must never derive a total from them.
 */
import type { ActivityLog, LogCategory } from '@/app/types/logging';
import { brusselsParts, dailyCounts, weekHourCounts } from './activity-heat';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days shown by the « Analyse » charts, today included. */
export const ANALYTICS_DAYS = 14;

export const AUDIT_PERIODS = ['7d', '30d', 'month', 'quarter'] as const;
export type AuditPeriod = (typeof AUDIT_PERIODS)[number];

export function isAuditPeriod(value: unknown): value is AuditPeriod {
  return AUDIT_PERIODS.includes(value as AuditPeriod);
}

/** A blocked access, or anything logged as an error. An event counts once, whatever it matches. */
export function isSecurityAlert(log: Pick<ActivityLog, 'category' | 'severity'>): boolean {
  return log.category === 'security' || log.severity === 'security' || log.severity === 'error';
}

/** First instant of an audit period (« month » is the UTC month, like the journal's partitions). */
export function auditPeriodStart(period: AuditPeriod, now: number): number {
  if (period === 'month') {
    const d = new Date(now);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  }
  const days = { '7d': 7, '30d': 30, quarter: 90 }[period];
  return now - days * DAY_MS;
}

/** First instant to read for the « Analyse » charts: one spare day, the charts count Brussels days. */
export function analyticsStart(now: number): number {
  return now - (ANALYTICS_DAYS + 1) * DAY_MS;
}

export interface AuditReport {
  totalLogs: number;
  uniqueVisitors: number;
  activeMembers: number;
  gpxDownloads: number;
  rideParticipations: number;
  adminMutations: number;
  securityAlerts: number;
  reviewedCount: number;
  flaggedCount: number;
  /** Share of the events a moderator reviewed, in percent. */
  moderationRate: number;
  /** ISO time of the oldest event counted, or null when there is none. */
  oldestEvent: string | null;
}

export function computeAuditReport(logs: readonly ActivityLog[]): AuditReport {
  const visitors = new Set<string>();
  const members = new Set<string>();
  const count = (test: (log: ActivityLog) => boolean): number => logs.filter(test).length;

  let oldest: ActivityLog | null = null;
  for (const log of logs) {
    if (log.user.isAuthenticated && log.user.userId) members.add(log.user.userId);
    else if (log.user.visitorId) visitors.add(log.user.visitorId);
    else if (log.context.ip) visitors.add(log.context.ip);
    if (!oldest || log.timestampMs < oldest.timestampMs) oldest = log;
  }

  const reviewedCount = count((l) => l.review?.status === 'reviewed');
  return {
    totalLogs: logs.length,
    uniqueVisitors: visitors.size,
    activeMembers: members.size,
    gpxDownloads: count(
      (l) => l.action === 'traces:gpx_download' || l.title.toLowerCase().includes('gpx')
    ),
    rideParticipations: count((l) => l.category === 'participation'),
    adminMutations: count((l) => l.category === 'admin'),
    securityAlerts: count(isSecurityAlert),
    reviewedCount,
    flaggedCount: count((l) => l.review?.status === 'flagged'),
    moderationRate: logs.length > 0 ? Math.round((reviewedCount / logs.length) * 100) : 0,
    oldestEvent: oldest?.timestamp ?? null,
  };
}

export interface ActivityAnalytics {
  total: number;
  /** Events per Brussels day, oldest first. */
  daily: { date: string; count: number }[];
  /** Day of week (Monday first) × hour, Brussels time. */
  weekHours: number[][];
  topRoutes: { title: string; count: number }[];
  byCategory: Record<LogCategory, number>;
}

/** Everything the « Analyse » tab draws, over the last 14 Brussels days. */
export function computeActivityAnalytics(
  logs: readonly ActivityLog[],
  now: Date = new Date()
): ActivityAnalytics {
  const daily = dailyCounts(logs, now, ANALYTICS_DAYS);
  const first = daily[0].date;
  const last = daily[daily.length - 1].date;
  const inWindow = logs.filter((log) => {
    const date = brusselsParts(log.timestamp)?.date;
    return date !== undefined && date >= first && date <= last;
  });

  const byCategory: Record<LogCategory, number> = {
    auth: 0,
    navigation: 0,
    participation: 0,
    admin: 0,
    security: 0,
  };
  const routes = new Map<string, number>();
  for (const log of inWindow) {
    if (byCategory[log.category] !== undefined) byCategory[log.category] += 1;
    const isRoute =
      log.action === 'traces:gpx_download' ||
      (log.category === 'navigation' && log.context.path?.startsWith('/traces/'));
    if (!isRoute) continue;
    const title =
      (log.metadata?.traceName as string) ||
      log.title.replace(/^Téléchargement GPX : /, '').replace(/^Consultation trace : /, '') ||
      log.context.path ||
      'Trace Blanmont';
    routes.set(title, (routes.get(title) ?? 0) + 1);
  }

  return {
    total: inWindow.length,
    daily,
    weekHours: weekHourCounts(inWindow),
    topRoutes: [...routes]
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    byCategory,
  };
}
