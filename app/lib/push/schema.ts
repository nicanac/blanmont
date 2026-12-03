import { z } from 'zod';
import { PUSH_TOPIC_IDS } from './topics';

/**
 * Push services a browser can hand out. The server POSTs to the subscription's endpoint, so an
 * endpoint on any other host is refused (a member must not be able to make the server call an
 * arbitrary URL). Chrome / Edge / Samsung: FCM and WNS, Firefox: Mozilla autopush, Safari: Apple.
 */
const PUSH_HOST_SUFFIXES = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return false;
    return PUSH_HOST_SUFFIXES.some((s) => url.hostname === s || url.hostname.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export const PushSubscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isAllowedPushEndpoint, 'Service de notification non reconnu.'),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
  topics: z
    .array(z.enum(PUSH_TOPIC_IDS))
    .min(1, 'Choisissez au moins un type de notification.')
    .refine((ids) => new Set(ids).size === ids.length, 'Un type ne peut apparaître qu’une fois.'),
});

export type PushSubscriptionInput = z.infer<typeof PushSubscriptionSchema>;

/** Message composed by the committee (back office). The link must stay on the site. */
export const AdminPushMessageSchema = z.object({
  title: z.string().trim().min(1, 'Le titre est requis.').max(60, '60 caractères au maximum.'),
  body: z.string().trim().min(1, 'Le message est requis.').max(180, '180 caractères au maximum.'),
  url: z
    .string()
    .trim()
    .max(200)
    .refine((u) => u === '' || (u.startsWith('/') && !u.startsWith('//')), 'Le lien doit commencer par « / » (page du site).')
    .default(''),
  target: z.enum(['all', 'me']).default('all'),
});

export type AdminPushMessageInput = z.input<typeof AdminPushMessageSchema>;
