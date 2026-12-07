/**
 * Sending web push (docs/pwa.md « Notifications »). Server only.
 * Dead subscriptions (the push service answers 404 / 410) are deleted on the way.
 */
import { sendNotification, setVapidDetails } from 'web-push';
import { after } from 'next/server';
import { vapidServerConfig } from './config';
import { listSubscriptions, removeSubscription } from './store';
import { pushLogEntry, recordPushSend, type PushSender } from './log';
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
 * Every attempted send is written to the push log (`sender` = the committee member, if any); a
 * failing log write never fails the send.
 */
export async function sendPush(
  topic: PushTopic,
  message: PushMessage,
  onlyMemberId?: string,
  sender?: PushSender,
): Promise<SendResult> {
  const result: SendResult = { recipients: 0, sent: 0, removed: 0, failed: 0 };
  const config = vapidServerConfig();
  if (!config) return { ...result, skipped: 'not-configured' };
  setVapidDetails(config.subject, config.publicKey, config.privateKey);

  const targets = (await listSubscriptions(onlyMemberId)).filter((s) => onlyMemberId || s.topics.includes(topic));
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
  await recordPushSend(pushLogEntry(topic, message, result, { target: onlyMemberId ? 'me' : 'all', sender })).catch((error) =>
    console.error('[push] log write failed:', error),
  );
  return result;
}

/**
 * Fire and forget, after the response is sent (a poll or a trace is saved first, the push never
 * delays or fails it). Outside a request (a script) it simply runs.
 */
export function notifyInBackground(topic: PushTopic, message: PushMessage): void {
  const run = (): Promise<void> =>
    sendPush(topic, message).then(
      () => undefined,
      (error) => console.error(`[push] ${topic} notification failed:`, error),
    );
  try {
    after(run);
  } catch {
    void run();
  }
}
