/**
 * Sending web push (docs/pwa.md « Notifications »). Server only.
 * Dead subscriptions (the push service answers 404 / 410) are deleted on the way.
 */
import { sendNotification, setVapidDetails } from 'web-push';
import { after } from 'next/server';
import { vapidServerConfig } from './config';
import { recordPushNotification } from './history';
import { listSubscriptions, removeSubscription } from './store';
import type { PushTopic } from './topics';

export interface PushMessage {
  title: string;
  body: string;
  /** Page of the site opened by a tap; must start with « / ». */
  url: string;
}

export interface SendResult {
  recipients: number;
  sent: number;
  removed: number;
  failed: number;
  /** Set when nothing was attempted because the VAPID keys are missing. */
  skipped?: 'not-configured';
}

const CHUNK = 20;
const TTL_SECONDS = 24 * 60 * 60;

/**
 * Sends `message` to every device subscribed to `topic`, or, with `onlyMemberId`, to that member's
 * devices whatever their topics (the « envoyez-moi un test » of the back office).
 */
export async function sendPush(topic: PushTopic, message: PushMessage, onlyMemberId?: string): Promise<SendResult> {
  const result: SendResult = { recipients: 0, sent: 0, removed: 0, failed: 0 };
  const config = vapidServerConfig();
  if (!config) return { ...result, skipped: 'not-configured' };
  setVapidDetails(config.subject, config.publicKey, config.privateKey);

  const targets = (await listSubscriptions(onlyMemberId)).filter((s) => onlyMemberId || s.topics.includes(topic));
  return deliver(targets, topic, message, result);
}

/**
 * Sends `message` to one member's devices subscribed to `topic` (a private message): unlike the
 * back-office test, a device that turned the topic off gets nothing.
 */
export async function sendPushToMember(memberId: string, topic: PushTopic, message: PushMessage): Promise<SendResult> {
  const result: SendResult = { recipients: 0, sent: 0, removed: 0, failed: 0 };
  const config = vapidServerConfig();
  if (!config) return { ...result, skipped: 'not-configured' };
  setVapidDetails(config.subject, config.publicKey, config.privateKey);

  const targets = (await listSubscriptions(memberId)).filter((s) => s.memberId === memberId && s.topics.includes(topic));
  return deliver(targets, topic, message, result);
}

async function deliver(
  targets: Awaited<ReturnType<typeof listSubscriptions>>,
  topic: PushTopic,
  message: PushMessage,
  result: SendResult,
): Promise<SendResult> {
  result.recipients = targets.length;
  const payload = JSON.stringify({ ...message, tag: topic });

  for (let i = 0; i < targets.length; i += CHUNK) {
    await Promise.all(
      targets.slice(i, i + CHUNK).map(async (target) => {
        try {
          await sendNotification({ endpoint: target.endpoint, keys: target.keys }, payload, { TTL: TTL_SECONDS });
          result.sent += 1;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await removeSubscription(target.memberId, target.endpoint).catch(() => {});
            result.removed += 1;
          } else {
            result.failed += 1;
          }
        }
      }),
    );
  }
  return result;
}

/**
 * Fire and forget, after the response is sent (a poll or a trace is saved first, the push never
 * delays or fails it). Outside a request (a script) it simply runs.
 */
export function notifyInBackground(topic: PushTopic, message: PushMessage): void {
  const run = (): Promise<void> =>
    sendPush(topic, message).then(
      (result) => {
        if (result.skipped) return;
        return recordPushNotification({
          topic,
          title: message.title,
          body: message.body,
          url: message.url || '/',
          status: result.recipients > 0 && result.sent === 0 && result.failed > 0 ? 'failed' : 'sent',
          kind: 'auto',
          at: new Date().toISOString(),
          recipients: result.recipients,
          sent: result.sent,
          failed: result.failed,
          removed: result.removed,
          actor: 'Automatique',
        }).then(() => undefined);
      },
      (error) => console.error(`[push] ${topic} notification failed:`, error),
    );
  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * Fire and forget push to one member (a private message), after the response is sent. Not kept in
 * the back-office history: a private message is nobody else's business.
 */
export function notifyMemberInBackground(memberId: string, topic: PushTopic, message: PushMessage): void {
  const run = (): Promise<void> =>
    sendPushToMember(memberId, topic, message).then(
      () => undefined,
      (error) => console.error(`[push] ${topic} notification to one member failed:`, error),
    );
  try {
    after(run);
  } catch {
    void run();
  }
}
