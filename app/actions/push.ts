'use server';

import { getSessionUser } from '../lib/auth/session';
import { requireSectionAccess } from '../lib/auth/admin-access';
import { recordActivity } from '../lib/logging/activityLogger';
import { isPushEnabled } from '../lib/push/config';
import { AdminPushMessageSchema, PushSubscriptionSchema, type AdminPushMessageInput } from '../lib/push/schema';
import { recordPushNotification, type PushNotificationRecord } from '../lib/push/history';
import { sendPush, type SendResult } from '../lib/push/send';
import { getDeviceTopics, removeSubscription, saveSubscription } from '../lib/push/store';
import type { PushTopic } from '../lib/push/topics';
import { safeValidate } from '../lib/validation';

type Ok<T = object> = ({ success: true } & T) | { success: false; error: string };

/** Member opts a device in, or changes its topics (same endpoint = same device). */
export async function savePushSubscriptionAction(input: unknown): Promise<Ok> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: 'Vous devez être connecté.' };
  if (!isPushEnabled()) return { success: false, error: 'Les notifications ne sont pas activées sur ce site.' };
  const validation = safeValidate(PushSubscriptionSchema, input);
  if (!validation.success) return { success: false, error: validation.errors[0]?.message ?? 'Abonnement invalide.' };
  return saveSubscription(session.id, validation.data);
}

export async function removePushSubscriptionAction(endpoint: unknown): Promise<Ok> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: 'Vous devez être connecté.' };
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return { success: false, error: 'Appareil inconnu.' };
  await removeSubscription(session.id, endpoint);
  return { success: true };
}

/** Topics saved for this device, or null when it is not (or no longer) subscribed on the server. */
export async function getPushTopicsAction(endpoint: unknown): Promise<PushTopic[] | null> {
  const session = await getSessionUser();
  if (!session || typeof endpoint !== 'string' || endpoint.length > 1000) return null;
  return getDeviceTopics(session.id, endpoint);
}

/** Back office « Notifications »: a message from the committee to every subscribed member, or a test to oneself. */
export async function sendAdminPushAction(
  input: AdminPushMessageInput,
): Promise<Ok<{ result: SendResult; notification: PushNotificationRecord }>> {
  const session = await requireSectionAccess('notifications');
  const validation = safeValidate(AdminPushMessageSchema, input);
  if (!validation.success) return { success: false, error: validation.errors[0]?.message ?? 'Message invalide.' };
  const { title, body, url, target } = validation.data;

  const result = await sendPush('message', { title, body, url: url || '/' }, target === 'me' ? session.id : undefined);
  if (result.skipped) return { success: false, error: 'Clés VAPID manquantes : les notifications ne sont pas configurées.' };

  const notification = await recordPushNotification({
    topic: 'message',
    title,
    body,
    url: url || '/',
    status: result.recipients > 0 && result.sent === 0 && result.failed > 0 ? 'failed' : 'sent',
    kind: target === 'me' ? 'test' : 'manual',
    at: new Date().toISOString(),
    recipients: result.recipients,
    sent: result.sent,
    failed: result.failed,
    removed: result.removed,
    actor: session.name,
  });

  await recordActivity({
    category: 'admin',
    action: 'admin:push_message_sent',
    title: `Notification ${target === 'me' ? '(test) ' : ''}envoyée : ${title}`,
    user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
    metadata: { title, body, url, target, recipients: result.recipients, sent: result.sent, removed: result.removed, failed: result.failed },
  }).catch((error) => console.error('[push] activity log failed:', error));
  return { success: true, result, notification };
}

