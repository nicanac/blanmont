/**
 * What a route sheet (/traces/[id]) shows around the trace: the calendar rides that follow it and
 * the photo albums of those rides.
 *
 * - Rides: every calendar event with this trace among its traces (`rideTraces()`, #255), main or
 *   per-group trace alike; upcoming ones first (soonest first), then the past ones (latest first).
 * - Albums, linked: the album names this trace (`traceId`) or one of those rides (`eventId`), or it
 *   is the Google Photos album the trace already points to (`photoAlbumUrl`).
 * - Albums, suggested: not linked to anything else, and sharing a place name with the trace or its
 *   rides ("Huy", "Andenne"), or whose photos were taken on the day of one of the rides (or, for an
 *   album not dated yet, created in the admin within days after one). Shown as
 *   suggestions; an admin confirms one by linking it in the gallery admin.
 *
 * Client-safe: no server imports.
 */
import type { CalendarEvent, PhotoAlbum, Trace } from '../types';
import { rideTraces, rideTraceTitle } from './ride-traces';
import { takenOn } from './event-albums';

/** A calendar ride as the route sheet prints it. */
export interface TraceRide {
  id: string;
  isoDate: string;
  location: string;
  group: string;
  departure: string;
  distances: string;
  /** Who rides this trace on that day ("GR1", "Grand parcours · 110 km"); '' for a single trace. */
  label: string;
}

export interface TraceRides {
  /** Today and later, soonest first. */
  upcoming: TraceRide[];
  /** Before today, latest first. */
  past: TraceRide[];
}

export type AlbumMatchReason =
  /** The album names this trace. */
  | 'trace'
  /** The album names one of the trace's rides. */
  | 'ride'
  /** The album is the trace's own Google Photos album. */
  | 'photo-link'
  /** A place of the trace or of a ride is in the album's title or description. */
  | 'place'
  /** The album was created in the admin within `DATE_WINDOW_DAYS` after a ride. */
  | 'date';

export interface TraceAlbumMatch {
  album: PhotoAlbum;
  reasons: AlbumMatchReason[];
  /** The ride the album belongs to (linked by `eventId`, or the ride its date points to). */
  ride?: TraceRide;
  /** The place names the album shares with the trace, as the trace spells them ("Huy"). */
  places: string[];
}

export interface TraceAlbums {
  linked: TraceAlbumMatch[];
  suggested: TraceAlbumMatch[];
}

/** An album created up to this many days after a ride is offered as that ride's album. */
export const DATE_WINDOW_DAYS = 7;
/** At most this many suggestions on a sheet. */
export const MAX_ALBUM_SUGGESTIONS = 4;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** "YYYY-MM-DD" from a stored date, '' when it is not one. */
const isoDay = (value: unknown): string => {
  const day = text(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
};

/**
 * Every ride of the calendar that follows `traceId`, split around `todayIso` (YYYY-MM-DD,
 * Brussels day). A ride with this trace twice (two groups) is listed once, with both labels.
 */
export function ridesForTrace(
  traceId: string,
  events: readonly CalendarEvent[],
  todayIso: string
): TraceRides {
  const upcoming: TraceRide[] = [];
  const past: TraceRide[] = [];
  if (!traceId) return { upcoming, past };

  for (const event of events) {
    const isoDate = isoDay(event?.isoDate);
    if (!event?.id || !isoDate) continue;
    const traces = rideTraces(event);
    const mine = traces.filter((t) => t.traceId === traceId);
    if (mine.length === 0) continue;

    const ride: TraceRide = {
      id: event.id,
      isoDate,
      location: text(event.location),
      group: text(event.group),
      departure: text(event.departure),
      distances: text(event.distances),
      label: mine
        .map((t) => rideTraceTitle(t, traces.length))
        .filter(Boolean)
        .join(' · '),
    };
    (isoDate >= todayIso ? upcoming : past).push(ride);
  }

  upcoming.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  past.sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  return { upcoming, past };
}

/**
 * Words that say nothing about where a ride went: the club's home, route vocabulary, French
 * function words. Compared after `fold()`.
 */
const NOT_A_PLACE = new Set(
  (
    'blanmont chastre saint martin cc club cyclo cyclos cyclistes peloton groupe groupes ' +
    'boucle tour tours sortie sorties parcours route routes trace traces circuit rando randonnee ' +
    'grand grande petit petite long longue court courte depart arrivee retour aller ' +
    'nord sud est ouest matin soir samedi dimanche semaine saison annee jour journee ' +
    'chronique photographique photo photos album albums plus moins tres bien beau belle ' +
    'les des une aux par sur sous dans avec pour sans vers via entre chez apres avant ' +
    'eglise place rue parking salle gare chemin avenue ' +
    'del della der den het van the and mur cote col' // "Mur de Huy": Huy is the place, mur is not.
  ).split(' ')
);

/** Lower case, no accents, apostrophes and dashes as spaces: "Saint-Hubert" → "saint hubert". */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * The place names of a free text ("Blanmont - Huy - Andenne", "Ottignies (église)"), keyed by
 * their folded form, valued by their spelling in the text. Words of 3 letters or more that are
 * not route vocabulary nor digits.
 */
export function placeWords(...values: readonly unknown[]): Map<string, string> {
  const places = new Map<string, string>();
  for (const value of values) {
    for (const word of text(value).split(/[^\p{L}\p{N}]+/u)) {
      const key = fold(word);
      if (key.length < 3 || /\d/.test(key) || NOT_A_PLACE.has(key) || places.has(key)) continue;
      places.set(key, word);
    }
  }
  return places;
}

/** The day an album was created in the admin, read from its id (`album_<ms>`); '' otherwise. */
function adminCreationDay(album: PhotoAlbum): string {
  // Albums migrated from the old site carry a placeholder createdAt (a made-up day at 10:00 UTC):
  // only the id of an album created in the admin (createPhotoAlbum) dates it for sure.
  const match = /^album_(\d{12,14})$/.exec(text(album.id));
  if (!match) return '';
  const date = new Date(Number(match[1]));
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

const DAY_MS = 86_400_000;

/** Days from `from` to `to` (both YYYY-MM-DD); NaN when one is missing. */
function daysBetween(from: string, to: string): number {
  if (!from || !to) return Number.NaN;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** A Google Photos share link without scheme, www, trailing slash nor query, for comparison. */
function linkKey(value: unknown): string {
  const url = text(value);
  if (!/^https?:\/\//i.test(url)) return '';
  return url
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

/** Latest ride first, then the latest album. */
function byRideThenAlbum(a: TraceAlbumMatch, b: TraceAlbumMatch): number {
  const ride = (b.ride?.isoDate ?? '').localeCompare(a.ride?.isoDate ?? '');
  if (ride !== 0) return ride;
  const year = (Number(b.album.year) || 0) - (Number(a.album.year) || 0);
  return year !== 0 ? year : text(b.album.createdAt).localeCompare(text(a.album.createdAt));
}

/**
 * The albums of a trace: those linked to it or to its rides, then up to `maxSuggestions`
 * suggestions (best first: place and date, then place, then date).
 */
export function albumsForTrace({
  trace,
  rides,
  albums,
  maxSuggestions = MAX_ALBUM_SUGGESTIONS,
}: {
  trace: Pick<Trace, 'id' | 'name' | 'start' | 'end' | 'photoAlbumUrl'>;
  rides: TraceRides;
  albums: readonly PhotoAlbum[];
  maxSuggestions?: number;
}): TraceAlbums {
  const allRides = [...rides.upcoming, ...rides.past];
  const rideById = new Map(allRides.map((r) => [r.id, r]));
  const traceAlbum = linkKey(trace.photoAlbumUrl);
  const places = placeWords(trace.name, trace.start, trace.end, ...allRides.map((r) => r.location));
  // Rides already ridden only: an album cannot follow a ride that has not happened yet.
  const pastRides = [...rides.past].sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  const linked: TraceAlbumMatch[] = [];
  const scored: { match: TraceAlbumMatch; score: number }[] = [];

  for (const album of albums) {
    if (!album?.id) continue;
    const eventId = text(album.eventId);
    const traceId = text(album.traceId);

    const reasons: AlbumMatchReason[] = [];
    if (traceId && traceId === trace.id) reasons.push('trace');
    const linkedRide = eventId ? rideById.get(eventId) : undefined;
    if (linkedRide) reasons.push('ride');
    if (traceAlbum && linkKey(album.externalAlbumUrl) === traceAlbum) reasons.push('photo-link');
    if (reasons.length > 0) {
      linked.push({ album, reasons, places: [], ...(linkedRide ? { ride: linkedRide } : {}) });
      continue;
    }
    // An album an admin tied to another trace or ride is that one's, never a suggestion here.
    if (eventId || traceId) continue;

    const words = placeWords(album.title, album.description);
    const shared = [...places.entries()].filter(([key]) => words.has(key)).map(([, spelled]) => spelled);

    // The ride on the day its photos were taken (read from Google Photos); without those days,
    // the latest ride the album was created in the admin within the window after.
    const created = adminCreationDay(album);
    const datedRide = album.takenFrom
      ? [...pastRides].reverse().find((r) => takenOn(album, r.isoDate))
      : created
        ? [...pastRides].reverse().find((r) => {
            const days = daysBetween(r.isoDate, created);
            return days >= 0 && days <= DATE_WINDOW_DAYS;
          })
        : undefined;

    if (shared.length === 0 && !datedRide) continue;
    const suggestionReasons: AlbumMatchReason[] = [];
    if (shared.length > 0) suggestionReasons.push('place');
    if (datedRide) suggestionReasons.push('date');
    scored.push({
      match: { album, reasons: suggestionReasons, places: shared.slice(0, 3), ...(datedRide ? { ride: datedRide } : {}) },
      score: Math.min(shared.length, 2) * 3 + (datedRide ? 4 : 0),
    });
  }

  linked.sort(byRideThenAlbum);
  const suggested = scored
    .sort((a, b) => b.score - a.score || byRideThenAlbum(a.match, b.match))
    .slice(0, Math.max(0, maxSuggestions))
    .map((s) => s.match);
  return { linked, suggested };
}

/** Photos of a public album a route sheet may print (its fan of prints). */
export const SHEET_ALBUM_PRINTS = 5;

/**
 * The albums as the route sheet sends them to the browser: what a plate prints, and the first
 * photos of public albums only. A members-only album's photos stay in the gallery, behind the login.
 */
export function albumsForSheet({ linked, suggested }: TraceAlbums): TraceAlbums {
  const slim = (match: TraceAlbumMatch): TraceAlbumMatch => {
    const { album } = match;
    const images = album.isPublic ? (album.images ?? []).filter(Boolean).slice(0, SHEET_ALBUM_PRINTS) : [];
    return {
      ...match,
      album: {
        id: album.id,
        title: text(album.title) || 'Album sans titre',
        description: '',
        year: album.year,
        category: album.category,
        // Members-only covers are capability URLs: this data feeds a cached public page.
        coverUrl: album.isPublic ? album.coverUrl : '',
        photoCount: album.photoCount,
        isPublic: Boolean(album.isPublic),
        createdAt: album.createdAt,
        ...(album.takenFrom ? { takenFrom: album.takenFrom, takenTo: album.takenTo ?? album.takenFrom } : {}),
        ...(images.length > 0 ? { images } : {}),
      },
    };
  };
  return { linked: linked.map(slim), suggested: suggested.map(slim) };
}
