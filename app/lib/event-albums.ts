/**
 * The photo albums of a calendar ride, for its sheet in the calendar (CalendarDrawer):
 * - linked: the albums an admin linked to the ride (`eventId`);
 * - candidates: albums linked to no ride whose photos were taken on the ride's day
 *   (`takenFrom` ≤ day ≤ `takenTo`, read from the Google Photos album). Date only: no title or
 *   place guess. Offered to admins, who link one in a click.
 *
 * Client-safe: no server imports.
 */
import type { CalendarEvent, PhotoAlbum } from '../types';

/** Photos of a public album the sheet may print. */
export const EVENT_ALBUM_PRINTS = 6;

/** An album as a ride sheet prints it. */
export interface EventAlbum {
  id: string;
  title: string;
  coverUrl: string;
  photoCount: number;
  isPublic: boolean;
  /** First photos, public albums only: a members-only album lends its cover alone. */
  images: string[];
  takenFrom?: string;
  takenTo?: string;
}

export interface EventAlbums {
  /** Ride id → albums linked to it, latest photo day first. */
  linked: Record<string, EventAlbum[]>;
  /** Ride id → unlinked albums taken on its day. */
  candidates: Record<string, EventAlbum[]>;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const isoDay = (value: unknown): string => {
  const day = text(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
};

/** What the calendar page sends of an album. */
export function eventAlbum(album: PhotoAlbum): EventAlbum {
  const isPublic = Boolean(album.isPublic);
  const images = isPublic ? (album.images ?? []).filter(Boolean).slice(0, EVENT_ALBUM_PRINTS) : [];
  const from = isoDay(album.takenFrom);
  const to = isoDay(album.takenTo) || from;
  return {
    id: album.id,
    title: text(album.title) || 'Album sans titre',
    // A members-only album's cover is a capability URL: it never reaches the cached public page.
    coverUrl: isPublic ? text(album.coverUrl) : '',
    photoCount: Number(album.photoCount) || (album.images?.length ?? 0),
    isPublic,
    images,
    ...(from ? { takenFrom: from, takenTo: to } : {}),
  };
}

/** True when the album's photos were taken on `day` (YYYY-MM-DD). */
export function takenOn(album: Pick<PhotoAlbum, 'takenFrom' | 'takenTo'>, day: string): boolean {
  const from = isoDay(album.takenFrom);
  if (!from || !day) return false;
  const to = isoDay(album.takenTo) || from;
  return from <= day && day <= to;
}

const byLatest = (a: EventAlbum, b: EventAlbum): number =>
  (b.takenFrom ?? '').localeCompare(a.takenFrom ?? '') || a.title.localeCompare(b.title, 'fr');

/**
 * Linked albums and same-day candidates of every ride. A candidate is offered to each ride of
 * its day (two rides the same day: the admin picks); an album linked to a ride is never a candidate.
 */
export function eventAlbums(events: readonly CalendarEvent[], albums: readonly PhotoAlbum[]): EventAlbums {
  const linked: Record<string, EventAlbum[]> = {};
  const candidates: Record<string, EventAlbum[]> = {};
  const ridesByDay = new Map<string, string[]>();
  const rideIds = new Set<string>();
  for (const e of events) {
    const day = isoDay(e?.isoDate);
    if (!e?.id || !day) continue;
    rideIds.add(e.id);
    ridesByDay.set(day, [...(ridesByDay.get(day) ?? []), e.id]);
  }

  for (const album of albums) {
    if (!album?.id) continue;
    const eventId = text(album.eventId);
    if (eventId) {
      if (rideIds.has(eventId)) (linked[eventId] ??= []).push(eventAlbum(album));
      continue;
    }
    const from = isoDay(album.takenFrom);
    if (!from) continue;
    const to = isoDay(album.takenTo) || from;
    for (const [day, ids] of ridesByDay) {
      if (day < from || day > to) continue;
      for (const id of ids) (candidates[id] ??= []).push(eventAlbum(album));
    }
  }

  for (const list of [...Object.values(linked), ...Object.values(candidates)]) list.sort(byLatest);
  return { linked, candidates };
}
