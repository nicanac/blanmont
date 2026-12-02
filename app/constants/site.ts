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

/** Host of SITE_URL, for `webcal://` links and as a fallback Host header. */
export const SITE_HOST = new URL(SITE_URL).host;
