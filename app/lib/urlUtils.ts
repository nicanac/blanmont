/**
 * Utility functions for URL sanitization and handling.
 */

export function sanitizeUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  // Strip enclosing quotes and HTML entities
  url = url.replace(/^(&quot;|"|'|&apos;)+|(&quot;|"|'|&apos;)+$/g, '');
  return url.trim();
}

/**
 * Checks whether a given URL points to a web UI (Strava, Garmin, Komoot) rather than a direct GPX file.
 */
export function isWebUiLink(url: string): boolean {
  if (!url) return false;
  return /strava\.com|garmin\.com|komoot/i.test(url);
}

/** Komoot tour URLs only (www.komoot.com / komoot.fr / komoot.de …). */
export function isKomootUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === 'https:' && /(^|\.)komoot\.[a-z]+$/.test(hostname);
  } catch {
    return false;
  }
}

/**
 * True when a URL points to an HTML route/activity web page (Komoot tour, Strava route/activity,
 * Garmin Connect course/activity, RideWithGPS route) rather than a direct image or GPX file.
 * Excludes direct Komoot `/download` GPX endpoints.
 */
export function isWebPageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (/(^|\.)komoot\.[a-z]+$/.test(host)) {
      if (/\/download\/?$/.test(path)) return false;
      return /\/tour\/\d+/.test(path) || path === '/' || path === '';
    }
    if (/(^|\.)strava\.com$/.test(host)) {
      return /\/(activities|routes)\//.test(path);
    }
    if (host === 'connect.garmin.com') {
      return /\/(modern|app)\/(course|activity)\//.test(path) || /\/embed\/course\//.test(path);
    }
    if (/(^|\.)ridewithgps\.com$/.test(host)) {
      return /\/(routes|trips)\//.test(path);
    }
    return false;
  } catch {
    return false;
  }
}

