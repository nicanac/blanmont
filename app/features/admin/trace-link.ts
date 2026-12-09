/**
 * Shared shapes of the link-first « Ajouter un parcours » flow (/admin/add-trace): what a pasted
 * link prefills, and the small helpers the page and the server resolver both use.
 * No server import here: the client bundles this file.
 */

/** Where a pasted link points. */
export type TraceLinkSource = 'garmin' | 'komoot' | 'strava' | 'gpx';

/** Terrain of a trace (`Trace['surfaceType']`). */
export type TraceSurfaceType = 'route' | 'gravel' | 'vtt' | 'mixte';

/** Names shown to the admin (« Prérempli depuis Garmin Connect »). */
export const TRACE_LINK_SOURCE_LABELS: Record<TraceLinkSource, string> = {
  garmin: 'Garmin Connect',
  komoot: 'Komoot',
  strava: 'Strava',
  gpx: 'un fichier GPX en ligne',
};

/** Every form value one link can give. Absent = the source did not say; the admin fills it. */
export interface TraceLinkPrefill {
  source: TraceLinkSource;
  /** The link as pasted (trimmed), saved as the trace's online map link (`mapUrl`). */
  url: string;
  /** Proposed name: the source's own, or « Parcours Sud-Est · 105 km » when that is only an id. */
  name: string;
  /** The source's name when it was replaced (shown so the admin can take it back). */
  sourceName?: string;
  /** km, one decimal. */
  distanceKm?: number;
  /** m, positive gain. */
  elevationM?: number;
  /** Value of the direction select (`'South-East'`). */
  direction?: string;
  /** Village or town of the first and last point (OpenStreetMap). */
  start?: string;
  end?: string;
  /** YYYY-MM-DD, when the source is a dated ride (Strava activity). */
  date?: string;
  surfaceType?: TraceSurfaceType;
  /** The author's description. */
  note?: string;
  photoLink?: string;
  /** Download link, only when the pasted link is itself a .gpx file. */
  gpxLink?: string;
  /** Simplified track (Google encoded polyline) for the map preview and the catalogue. */
  polyline?: string;
  /** Full track as GPX: saved with the trace (elevation profile, member download). */
  gpxContent?: string;
}

/** Why a link gave nothing; the page offers the matching way out. */
export type TraceLinkFailure =
  | 'invalid'
  | 'unsupported'
  | 'garmin-activity'
  | 'strava-route'
  | 'blocked-link'
  | 'unreadable'
  | 'strava-auth';

export type TraceLinkPrefillResult =
  | { ok: true; prefill: TraceLinkPrefill }
  | { ok: false; reason: TraceLinkFailure; error: string; stravaAuthUrl?: string };

/**
 * The first http(s) link in what was pasted: share sheets add text around it
 * (« Regarde ce tour sur komoot : https://… »). Trailing punctuation is dropped.
 */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"'«»]+/i);
  return match ? match[0].replace(/[.,;:!?)\]]+$/, '') : null;
}

/** The source a link is read from, guessed from its address alone (no fetch). */
export function guessTraceLinkSource(url: string): TraceLinkSource | null {
  try {
    const { hostname, pathname } = new URL(url);
    if (hostname === 'connect.garmin.com') return 'garmin';
    if (/(^|\.)komoot\.[a-z]+$/i.test(hostname)) return 'komoot';
    if (/(^|\.)strava\.com$/i.test(hostname)) return 'strava';
    if (/\.gpx$/i.test(pathname)) return 'gpx';
    return null;
  } catch {
    return null;
  }
}

/** French names of the form fields a prefill filled, in form order, for the summary line. */
export function prefilledFieldLabels(prefill: TraceLinkPrefill): string[] {
  const filled: [boolean, string][] = [
    [Boolean(prefill.name), 'nom'],
    [prefill.date !== undefined, 'date'],
    [prefill.distanceKm !== undefined, 'distance'],
    [prefill.elevationM !== undefined, 'dénivelé'],
    [Boolean(prefill.direction), 'direction'],
    [Boolean(prefill.start), 'départ'],
    [Boolean(prefill.end), 'arrivée'],
    [Boolean(prefill.surfaceType), 'terrain'],
    [Boolean(prefill.note), 'description'],
    [Boolean(prefill.photoLink), 'photo'],
    [Boolean(prefill.gpxContent || prefill.polyline), 'tracé'],
  ];
  return filled.filter(([on]) => on).map(([, label]) => label);
}

/** « nom, distance et tracé »: a French list with « et » before the last item. */
export function joinFrench(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

/** Today in Brussels, YYYY-MM-DD (the club's calendar day, whatever the server's zone). */
export function todayInBrussels(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
