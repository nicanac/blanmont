/**
 * Push notification history & upcoming scheduled notifications (back office /admin/notifications).
 *
 * Sent notifications live in RTDB under `push-notifications/{id}` (Admin SDK only). Older manual
 * sends recorded only in `activity-logs` (`admin:push_message_sent`) are merged on read so the
 * history starts populated right away.
 */
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { isMockMode } from '@/app/lib/firebase/client';
import { getActivityLogs, getYearMonthKey } from '@/app/lib/logging/activityLogger';
import { isPushTopic, type PushTopic } from './topics';

const NODE = 'push-notifications';

export type PushNotificationStatus = 'sent' | 'failed' | 'scheduled';
export type PushNotificationKind = 'manual' | 'test' | 'auto' | 'scheduled';

export interface PushNotificationRecord {
  id: string;
  topic: PushTopic;
  title: string;
  body: string;
  url: string;
  status: PushNotificationStatus;
  kind: PushNotificationKind;
  /** ISO timestamp: sent time for sent/failed, next scheduled run for scheduled. */
  at: string;
  recipients: number;
  sent: number;
  failed: number;
  removed: number;
  /** Failures by cause (HTTP status of the push service, or « network »). */
  errors?: Record<string, number>;
  /** Admin name for manual/test, or « Automatique » for automatic/scheduled notifications. */
  actor?: string;
  /** Recurrence hint for scheduled entries (e.g. « Chaque lundi à 7 h »). */
  schedule?: string;
}

/** « failed » when there were devices to reach and none got the notification. */
export function deliveryStatus(result: { recipients: number; sent: number }): 'sent' | 'failed' {
  return result.recipients > 0 && result.sent === 0 ? 'failed' : 'sent';
}

function normalizeErrors(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const entries = Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number');
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** « 7 h » in winter, « 8 h » in summer: the server's cron runs on UTC. */
function brusselsHour(at: Date): string {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: 'numeric' }).format(at);
  return `${Number(hour)} h`;
}

/** Next occurrence of Monday at `utcHour`:00 UTC strictly after `now` (weekend poll cron). */
export function nextMondayAtUtcHour(now: Date = new Date(), utcHour = 6): Date {
  const candidate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), utcHour, 0, 0, 0),
  );
  const day = candidate.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  let daysUntilMonday = (1 - day + 7) % 7;
  if (daysUntilMonday === 0 && candidate.getTime() <= now.getTime()) {
    daysUntilMonday = 7;
  }
  candidate.setUTCDate(candidate.getUTCDate() + daysUntilMonday);
  return candidate;
}

/** Upcoming automatic push notifications driven by scheduled jobs (VPS crontab). */
export function buildScheduledNotifications(
  byTopic: Record<PushTopic, number>,
  now: Date = new Date(),
): PushNotificationRecord[] {
  const nextPollRun = nextMondayAtUtcHour(now, 6);
  return [
    {
      id: 'scheduled-weekend-poll',
      topic: 'sondage',
      title: 'Nouveau sondage du week-end',
      body: 'Création automatique du sondage hebdomadaire et alerte aux membres abonnés.',
      url: '/sondage',
      status: 'scheduled',
      kind: 'scheduled',
      at: nextPollRun.toISOString(),
      recipients: byTopic.sondage ?? 0,
      sent: 0,
      failed: 0,
      removed: 0,
      actor: 'Automatique',
      schedule: `Chaque lundi à ${brusselsHour(nextPollRun)}`,
    },
  ];
}

function normalizeRecord(id: string, raw: Record<string, unknown>): PushNotificationRecord | null {
  if (typeof raw.title !== 'string' || typeof raw.at !== 'string') return null;
  const status: PushNotificationStatus =
    raw.status === 'failed' || raw.status === 'scheduled' ? raw.status : 'sent';
  const kind: PushNotificationKind =
    raw.kind === 'test' || raw.kind === 'auto' || raw.kind === 'scheduled' ? raw.kind : 'manual';
  return {
    id,
    topic: isPushTopic(raw.topic) ? raw.topic : 'message',
    title: raw.title,
    body: typeof raw.body === 'string' ? raw.body : '',
    url: typeof raw.url === 'string' ? raw.url : '/',
    status,
    kind,
    at: raw.at,
    recipients: Number(raw.recipients ?? 0) || 0,
    sent: Number(raw.sent ?? 0) || 0,
    failed: Number(raw.failed ?? 0) || 0,
    removed: Number(raw.removed ?? 0) || 0,
    errors: normalizeErrors(raw.errors),
    actor: typeof raw.actor === 'string' ? raw.actor : undefined,
    schedule: typeof raw.schedule === 'string' ? raw.schedule : undefined,
  };
}

/** Persists a sent (or failed) push notification into RTDB. Never throws if storage is unavailable. */
export async function recordPushNotification(
  entry: Omit<PushNotificationRecord, 'id'>,
): Promise<PushNotificationRecord> {
  const id = `push_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: PushNotificationRecord = { id, ...entry };
  if (isMockMode) return record;
  try {
    // RTDB refuses undefined values (`errors` of a send without failure): drop them.
    await getAdminDatabase().ref(`${NODE}/${id}`).set(JSON.parse(JSON.stringify(record)));
  } catch (error) {
    console.error('[push] failed to store notification history:', error);
  }
  return record;
}

/** Recent months keys (current + previous 2 months) for backfilling historical activity logs. */
function recentYearMonths(now: Date = new Date()): string[] {
  const months: string[] = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push(getYearMonthKey(d));
  }
  return months;
}

/**
 * Lists sent notifications newest-first, combining `push-notifications` with historical
 * `admin:push_message_sent` activity logs (deduplicated by title + minute window).
 */
export async function listPushNotifications(limit = 100): Promise<PushNotificationRecord[]> {
  if (isMockMode) return [];
  const stored: PushNotificationRecord[] = [];
  try {
    const snap = await getAdminDatabase().ref(NODE).once('value');
    const raw = (snap.val() ?? {}) as Record<string, Record<string, unknown>>;
    for (const [id, value] of Object.entries(raw)) {
      if (!value || typeof value !== 'object') continue;
      const item = normalizeRecord(id, value);
      if (item) stored.push(item);
    }
  } catch (error) {
    console.error('[push] failed to read notification history:', error);
  }

  // Backfill older manual committee sends that predated the push-notifications node.
  const legacy: PushNotificationRecord[] = [];
  try {
    const logsByMonth = await Promise.all(
      recentYearMonths().map((yearMonth) =>
        getActivityLogs({ category: 'admin', yearMonth, limit: 200 }).catch(() => []),
      ),
    );
    for (const log of logsByMonth.flat()) {
      if (log.action !== 'admin:push_message_sent') continue;
      const meta = log.metadata ?? {};
      const title =
        typeof meta.title === 'string' && meta.title.trim()
          ? meta.title
          : log.title.replace(/^Notification\s+(?:\(test\)\s+)?envoyée\s*:\s*/i, '');
      const atMs = new Date(log.timestamp).getTime();
      const duplicate = stored.some(
        (s) => s.title === title && Math.abs(new Date(s.at).getTime() - atMs) < 60_000,
      );
      if (duplicate) continue;
      const recipients = Number(meta.recipients ?? 0) || 0;
      const sent = Number(meta.sent ?? 0) || 0;
      const failed = Number(meta.failed ?? 0) || 0;
      const removed = Number(meta.removed ?? 0) || 0;
      legacy.push({
        id: `log_${log.id}`,
        topic: 'message',
        title,
        body: typeof meta.body === 'string' ? meta.body : '',
        url: typeof meta.url === 'string' && meta.url ? meta.url : '/',
        status: deliveryStatus({ recipients, sent }),
        kind: meta.target === 'me' ? 'test' : 'manual',
        at: log.timestamp,
        recipients,
        sent,
        failed,
        removed,
        actor: log.user?.userName || undefined,
      });
    }
  } catch {
    // Activity log backfill is best-effort.
  }

  return [...stored, ...legacy]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
