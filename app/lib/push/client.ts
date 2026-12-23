/**
 * Browser side of web push (docs/pwa.md « Notifications »). Every call is feature-detected.
 * The permission prompt must come from a tap: call `subscribeDevice` from a click handler.
 */
import { isIosDevice } from '@/app/lib/pwa/install-prompt';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** iPhone / iPad outside the installed app: Safari offers no push there, only the home-screen app does. */
export function needsIosInstall(): boolean {
  return typeof navigator !== 'undefined' && isIosDevice(navigator) && !pushSupported();
}

/** The VAPID public key is base64url; the Push API wants bytes. */
export function urlBase64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * True when the browser subscribed with another VAPID key than the site's: the push service then
 * refuses every send. Unknown (a browser that does not expose the key) counts as current.
 */
export function hasOutdatedKey(subscription: PushSubscription, publicKey: string): boolean {
  const used = subscription.options?.applicationServerKey;
  if (!used) return false;
  const current = urlBase64ToBytes(publicKey);
  const bytes = new Uint8Array(used);
  return bytes.length !== current.length || bytes.some((byte, i) => byte !== current[i]);
}

/** Asks the permission, then subscribes this device. Resolves null when the permission is refused. */
export async function subscribeDevice(publicKey: string): Promise<PushSubscription | null> {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing && !hasOutdatedKey(existing, publicKey)) return existing;
  // The browser refuses a second subscription with another key until the first one is gone.
  await existing?.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToBytes(publicKey),
  });
}

/** Unsubscribes this device in the browser; resolves its endpoint so the server can forget it. */
export async function unsubscribeDevice(): Promise<string | null> {
  const subscription = await currentSubscription();
  if (!subscription) return null;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  return endpoint;
}
