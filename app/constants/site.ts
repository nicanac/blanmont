/**
 * Public address of the site, for every absolute URL the app writes: metadata (og:url, OG images),
 * JSON-LD, share texts, calendar feed links, QR fallbacks before hydration.
 *
 * The club's own domains do not serve the site yet (2026-12-02: cc-blanmont.be does not exist,
 * blanmont.be is parked with no web record), so this is the Vercel production URL. When a custom
 * domain is connected on Vercel, change this one line.
 *
 * Not for identities: the ICS event UIDs keep `@blanmont.be` (app/lib/calendar-ics.ts), because a
 * changed UID makes every subscribed calendar duplicate its events.
 */
export const SITE_URL = 'https://blanmont.vercel.app';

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
