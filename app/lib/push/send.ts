/**
 * Sending web push (docs/pwa.md « Notifications »). Server only.
 * Dead subscriptions (the push service answers 404 / 410, or refuses the site's key for a device
 * that subscribed with another one) are deleted on the way.
 */
import { sendNotification, setVapidDetails } from 'web-push';
import { after } from 'next/server';
import { vapidServerConfig } from './config';
import { deliveryStatus, recordPushNotification } from './history';
import { listSubscriptions, removeSubscription, type StoredPushSubscription } from './store';
import type { PushTopic } from './topics';
import { assertNotSimulating, isSimulatingRequest } from '@/app/lib/auth/simulation-guard';
import { isPractising } from '@/app/lib/practice-club/mode';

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
  /** Failures by cause: the HTTP status of the push service, or « network ». Only set after a failure. */
  errors?: Record<string, number>;
  /** Set when nothing was attempted because the VAPID keys are missing. */
  skipped?: 'not-configured';
}

const CHUNK = 20;
const TTL_SECONDS = 24 * 60 * 60;
/** Longest TTL the push services keep a message (FCM: 28 days). */
export const MAX_TTL_SECONDS = 28 * 24 * 60 * 60;

interface PushError {
  statusCode?: number;
  body?: unknown;
}

/**
 * The push service does not accept this site's VAPID key for the device: Google answers 403,
 * Mozilla 401, Apple 400 with a « VapidPkHashMismatch » reason.
 */
function isKeyRefused({ statusCode, body }: PushError): boolean {
  if (statusCode === 401 || statusCode === 403) return true;
  return statusCode === 400 && /vapid/i.test(String(body ?? ''));
}

/**
 * True when the subscription can never work again. A refused key alone does not prove it (a wrong
 * private key on the server is refused for every device), so a device known to have subscribed with
 * the current key is kept.
 */
function isDeadSubscription(
  error: PushError,
  target: StoredPushSubscription,
  publicKey: string
): boolean {
  if (error.statusCode === 404 || error.statusCode === 410) return true;
  return isKeyRefused(error) && target.vapidKey !== publicKey;
}

export interface SendOptions {
  /** How long a device that is off keeps the push waiting, in seconds (default one day). */
  ttlSeconds?: number;
}

/**
 * Sends `message` to every device subscribed to `topic`, or, with `onlyMemberId`, to that member's
 * devices whatever their topics (the « envoyez-moi un test » of the back office).
 */
export async function sendPush(
  topic: PushTopic,
  message: PushMessage,
  onlyMemberId?: string
): Promise<SendResult> {
  return deliver(
    topic,
    message,
    onlyMemberId,
    (s) => Boolean(onlyMemberId) || s.topics.includes(topic),
    {}
  );
}

/** Sends `message` to the devices of one member that receive `topic` (a personal automatic notification). */
export async function sendPushToMember(
  topic: PushTopic,
  message: PushMessage,
  memberId: string,
  options: SendOptions = {}
): Promise<SendResult> {
  return deliver(topic, message, memberId, (s) => s.topics.includes(topic), options);
}

async function deliver(
  topic: PushTopic,
  message: PushMessage,
  memberId: string | undefined,
  receives: (subscription: StoredPushSubscription) => boolean,
  options: SendOptions
): Promise<SendResult> {
  if (isPractising()) {
    // The devices of the invented club: each of them « receives » it.
    const recipients = (await listSubscriptions(memberId)).filter(receives).length;
    return { recipients, sent: recipients, removed: 0, failed: 0 };
  }
  await assertNotSimulating(); // « Voir en tant que… »: nothing leaves the site while simulating
  const result: SendResult = { recipients: 0, sent: 0, removed: 0, failed: 0 };
  const config = vapidServerConfig();
  if (!config) return { ...result, skipped: 'not-configured' };
  setVapidDetails(config.subject, config.publicKey, config.privateKey);

  const targets = (await listSubscriptions(memberId)).filter(receives);
  result.recipients = targets.length;
  const payload = JSON.stringify({ ...message, tag: topic });
  const ttl = Math.min(
    MAX_TTL_SECONDS,
    Math.max(60, Math.round(options.ttlSeconds ?? TTL_SECONDS))
  );

  for (let i = 0; i < targets.length; i += CHUNK) {
    await Promise.all(
      targets.slice(i, i + CHUNK).map(async (target) => {
        try {
          await sendNotification({ endpoint: target.endpoint, keys: target.keys }, payload, {
            TTL: ttl,
          });
          result.sent += 1;
        } catch (error) {
          const failure = error as PushError;
          if (isDeadSubscription(failure, target, config.publicKey)) {
            await removeSubscription(target.memberId, target.endpoint).catch(() => {});
            result.removed += 1;
          } else {
            const cause = failure.statusCode ? String(failure.statusCode) : 'network';
            result.failed += 1;
            result.errors = { ...result.errors, [cause]: (result.errors?.[cause] ?? 0) + 1 };
            // Host only: the full endpoint is a secret of the device.
            console.error(
              `[push] ${topic}: ${new URL(target.endpoint).host} refused a notification (${cause}):`,
              String(failure.body || (error as Error).message).slice(0, 200)
            );
          }
        }
      })
    );
  }
  return result;
}

/**
 * Fire and forget, after the response is sent (a poll or a trace is saved first, the push never
 * delays or fails it). Outside a request (a script) it simply runs.
 */
export function notifyInBackground(topic: PushTopic, message: PushMessage): void {
  // Capture request-scoped View-As state before `after()` leaves the HTTP cookie scope.
  const simulatingPromise = isSimulatingRequest();
  const run = async (): Promise<void> => {
    if (await simulatingPromise) return;
    await sendPush(topic, message).then(
      (result) => {
        if (result.skipped) return;
        return recordPushNotification({
          topic,
          title: message.title,
          body: message.body,
          url: message.url || '/',
          status: deliveryStatus(result),
          kind: 'auto',
          at: new Date().toISOString(),
          recipients: result.recipients,
          sent: result.sent,
          failed: result.failed,
          removed: result.removed,
          errors: result.errors,
          actor: 'Automatique',
        }).then(() => undefined);
      },
      (error) => console.error(`[push] ${topic} notification failed:`, error)
    );
  };
  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * Fire and forget, after the response is sent: tells one member (a private message) without
 * delaying or failing the action that triggered it. Not recorded in the back-office history.
 */
export function notifyMemberInBackground(
  memberId: string,
  topic: PushTopic,
  message: PushMessage
): void {
  const simulatingPromise = isSimulatingRequest();
  const run = async (): Promise<void> => {
    if (await simulatingPromise) return;
    await sendPushToMember(topic, message, memberId).then(
      () => undefined,
      (error) => console.error(`[push] ${topic} notification to one member failed:`, error)
    );
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
