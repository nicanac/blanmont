/**
 * Public address of the site, for every absolute URL the app writes: metadata (og:url, OG images),
 * JSON-LD, share texts, calendar feed links, QR fallbacks before hydration.
 *
 * Defaults to the Vercel production URL when `NEXT_PUBLIC_SITE_URL` is unset (local dev, tests,
 * Vercel). On Dokploy or once `cyclo-blanmont.be` DNS cuts over, set `NEXT_PUBLIC_SITE_URL` at
 * build and runtime so every canonical URL, feed link, and share text matches the active host.
 *
 * Not for identities: the ICS event UIDs keep `@blanmont.be` (app/lib/calendar-ics.ts), because a
 * changed UID makes every subscribed calendar duplicate its events.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://blanmont.vercel.app'
).replace(/\/+$/, '');

/**
 * Share picture of every page without its own (1200×630, the territory sheet around the
 * Place de la Féchère). Pages that set `openGraph` replace the layout's object as a whole, so
 * they spread this in explicitly.
 */
export const OG_IMAGE = {
  url: '/og/feuille-de-blanmont.jpg',
  width: 1200,
  height: 630,
  alt: 'La feuille de Blanmont : la carte du territoire du CC Saint-Martin Blanmont',
} as const;

/** Host of SITE_URL, for `webcal://` links and as a fallback Host header. */
export const SITE_HOST = new URL(SITE_URL).host;
