/**
 * History of web push sends: `push-log/{id}` in RTDB (docs/database.md). Server only, Admin SDK
 * (the root rules deny every client). One entry per call to `sendPush` that was attempted, so the
 * back office can list what was sent, when, to how many devices and by whom (#515).
 */
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import type { PushMessage, SendResult } from './send';
import { PUSH_TOPIC_IDS, type PushTopic } from './topics';

const NODE = 'push-log';
/** Entries shown in the back office; older ones stay stored. */
export const PUSH_LOG_LIMIT = 100;

export interface PushSender {
  id: string;
  name: string;
}

export interface PushLogEntry extends PushMessage {
  id: string;
  /** ISO time the send finished. */
  sentAt: string;
  topic: PushTopic;
  /** `all`: every device subscribed to the topic; `me`: the test a committee member sends to themself. */
  target: 'all' | 'me';
  /** Committee member who sent it; absent for the automatic ones (poll, trace). */
  sender?: PushSender;
  recipients: number;
  sent: number;
  removed: number;
  failed: number;
}

export type NewPushLogEntry = Omit<PushLogEntry, 'id'>;

/** Builds the entry for one finished send. */
export function pushLogEntry(
  topic: PushTopic,
  message: PushMessage,
  result: SendResult,
  options: { target: 'all' | 'me'; sender?: PushSender; at?: Date },
): NewPushLogEntry {
  return {
    sentAt: (options.at ?? new Date()).toISOString(),
    topic,
    title: message.title,
    body: message.body,
    url: message.url,
    target: options.target,
    ...(options.sender ? { sender: { id: options.sender.id, name: options.sender.name } } : {}),
    recipients: result.recipients,
    sent: result.sent,
    removed: result.removed,
    failed: result.failed,
  };
}

export async function recordPushSend(entry: NewPushLogEntry): Promise<void> {
  await getAdminDatabase().ref(NODE).push(entry);
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Latest sends, newest first. Malformed entries are skipped. Push keys sort by creation time, so
 * ordering by key needs no `.indexOn` rule.
 */
export async function listPushLog(limit = PUSH_LOG_LIMIT): Promise<PushLogEntry[]> {
  const snap = await getAdminDatabase().ref(NODE).orderByKey().limitToLast(limit).once('value');
  const raw = (snap.val() ?? {}) as Record<string, Record<string, unknown> | null>;
  return Object.entries(raw)
    .flatMap(([id, e]): PushLogEntry[] => {
      if (!e || typeof e.sentAt !== 'string' || !(PUSH_TOPIC_IDS as readonly unknown[]).includes(e.topic)) return [];
      const sender = e.sender as { id?: unknown; name?: unknown } | undefined;
      return [
        {
          id,
          sentAt: e.sentAt,
          topic: e.topic as PushTopic,
          title: text(e.title),
          body: text(e.body),
          url: text(e.url) || '/',
          target: e.target === 'me' ? 'me' : 'all',
          ...(typeof sender?.id === 'string' ? { sender: { id: sender.id, name: text(sender.name) } } : {}),
          recipients: count(e.recipients),
          sent: count(e.sent),
          removed: count(e.removed),
          failed: count(e.failed),
        },
      ];
    })
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}
