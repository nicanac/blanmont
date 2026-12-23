/**
 * RTDB storage of push subscriptions: `push-subscriptions/{memberId}/{id}`, id = hash of the
 * endpoint (docs/database.md). Admin SDK only (the rules deny every client): the keys of a
 * subscription let anyone who holds them push to that device.
 */
import { createHash } from 'node:crypto';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { vapidPublicKey } from './config';
import { effectiveTopics, type PushTopic } from './topics';
import type { PushSubscriptionInput } from './schema';

const NODE = 'push-subscriptions';
export const MAX_DEVICES_PER_MEMBER = 10;

export interface StoredPushSubscription {
  memberId: string;
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  topics: PushTopic[];
  /** VAPID public key the device subscribed with; missing on devices saved before 2026-12-23. */
  vapidKey?: string;
}

export const subscriptionId = (endpoint: string): string =>
  createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

/** Saves (or updates the topics of) one device. Fails when the member already has too many devices. */
export async function saveSubscription(
  memberId: string,
  input: PushSubscriptionInput,
): Promise<{ success: true } | { success: false; error: string }> {
  const id = subscriptionId(input.endpoint);
  const memberRef = getAdminDatabase().ref(`${NODE}/${memberId}`);
  const existing = (await memberRef.once('value')).val() as Record<string, unknown> | null;
  if (existing && !(id in existing) && Object.keys(existing).length >= MAX_DEVICES_PER_MEMBER) {
    return { success: false, error: `Maximum ${MAX_DEVICES_PER_MEMBER} appareils : désactivez-en un d’abord.` };
  }
  const now = new Date().toISOString();
  await memberRef.child(id).update({
    endpoint: input.endpoint,
    keys: input.keys,
    topics: input.topics,
    // A push service only accepts the key the device subscribed with: see `deliver` in send.ts.
    vapidKey: vapidPublicKey(),
    updatedAt: now,
    ...(existing && id in existing ? {} : { createdAt: now }),
  });
  return { success: true };
}

export async function removeSubscription(memberId: string, endpoint: string): Promise<void> {
  await getAdminDatabase().ref(`${NODE}/${memberId}/${subscriptionId(endpoint)}`).remove();
}

/** Topics this device receives (app/lib/push/topics `effectiveTopics`), or null when it is not subscribed. */
export async function getDeviceTopics(memberId: string, endpoint: string): Promise<PushTopic[] | null> {
  const snap = await getAdminDatabase().ref(`${NODE}/${memberId}/${subscriptionId(endpoint)}`).once('value');
  const device = snap.val() as { topics?: unknown; updatedAt?: unknown } | null;
  if (!Array.isArray(device?.topics)) return null;
  return effectiveTopics(device.topics, typeof device.updatedAt === 'string' ? device.updatedAt : null);
}

/** Every stored device (optionally one member's), for sending and for the admin counters. */
export async function listSubscriptions(memberId?: string): Promise<StoredPushSubscription[]> {
  const snap = await getAdminDatabase().ref(memberId ? `${NODE}/${memberId}` : NODE).once('value');
  const raw = (snap.val() ?? {}) as Record<string, unknown>;
  const byMember: [string, Record<string, Record<string, unknown>>][] = memberId
    ? [[memberId, raw as Record<string, Record<string, unknown>>]]
    : Object.entries(raw as Record<string, Record<string, Record<string, unknown>>>);
  return byMember.flatMap(([member, devices]) =>
    Object.entries(devices ?? {}).flatMap(([id, d]) => {
      const keys = d?.keys as { p256dh?: unknown; auth?: unknown } | undefined;
      if (typeof d?.endpoint !== 'string' || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') return [];
      return [
        {
          memberId: member,
          id,
          endpoint: d.endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
          topics: Array.isArray(d.topics)
            ? effectiveTopics(d.topics, typeof d.updatedAt === 'string' ? d.updatedAt : null)
            : [],
          ...(typeof d.vapidKey === 'string' ? { vapidKey: d.vapidKey } : {}),
        },
      ];
    }),
  );
}
