/**
 * Web push configuration. Push stays off (no button, no send) until both VAPID keys are set, and it
 * needs the PWA flag because the push handler lives in public/sw.js (docs/pwa.md).
 *
 * Keys: `npx web-push generate-vapid-keys`, then NEXT_PUBLIC_VAPID_PUBLIC_KEY (also read by the
 * browser, inlined at build time) and VAPID_PRIVATE_KEY (server only) in the environment of the app (Dokploy). Never commit them.
 */
import { SITE_URL } from '@/app/constants/site';
import { isPwaEnabled } from '@/app/lib/pwa/config';

export function vapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? '';
}

/** Browser side: show the opt-in. */
export function isPushEnabled(): boolean {
  return isPwaEnabled() && vapidPublicKey() !== '';
}

/** Server side: the keys needed to sign a send. Contact subject defaults to the site URL. */
export function vapidServerConfig(): { subject: string; publicKey: string; privateKey: string } | null {
  const publicKey = vapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? '';
  if (!publicKey || !privateKey) return null;
  return { subject: process.env.VAPID_SUBJECT?.trim() || SITE_URL, publicKey, privateKey };
}
