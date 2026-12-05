/**
 * Photo helpers of the gallery: image sizes from Google Photos, accessibility of an album and the
 * shareable address of an album or of one of its photos. No React here: the home page plates
 * (a server component) use it too. The view transitions live in ./morph.ts.
 */
import type { PhotoAlbum } from '../types';

/** Image widths requested from Google Photos, by place. */
export const PHOTO_WIDTH = {
  /** Film strip under the viewer. */
  strip: 160,
  /** Prints of the album fan. */
  print: 320,
  /** Contact sheet and mosaic. */
  thumb: 480,
  /** Album cards of the grid. */
  card: 800,
  /** Album cover in the dialog and the front-page reel. */
  hero: 1600,
  /** Full-screen viewer. */
  full: 2048,
} as const;

const GOOGLE_PHOTOS_HOST = /(^|\.)googleusercontent\.com$/i;

/**
 * Asks Google Photos for an image `width` pixels wide. Its address carries the size after the last
 * `=` of the path (`…/pw/<token>=w480`); without one it serves a 512 px image, too small for the
 * viewer and too big for a film strip. Any other host is returned as it is.
 */
export function photoSrc(url: string, width: number): string {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    if (!GOOGLE_PHOTOS_HOST.test(parsed.hostname)) return url;
    const { pathname } = parsed;
    const eq = pathname.lastIndexOf('=');
    const base = eq > pathname.lastIndexOf('/') ? pathname.slice(0, eq) : pathname;
    parsed.pathname = `${base}=w${Math.max(1, Math.round(width))}`;
    return parsed.toString();
  } catch {
    return url;
  }
}

/** The images of an album, the cover alone when it has no other. */
export function albumImages(album: PhotoAlbum | null | undefined): string[] {
  if (!album) return [];
  if (album.images && album.images.length > 0) return album.images;
  return album.coverUrl ? [album.coverUrl] : [];
}

/** A member sees every album; a visitor only the public ones. */
export function canSeeAlbum(album: PhotoAlbum, isAuthed: boolean): boolean {
  return isAuthed || Boolean(album.isPublic);
}

/** "1 photo", "42 photos". */
export function photoLabel(count: number): string {
  return `${count} ${count > 1 ? 'photos' : 'photo'}`;
}

/** The gallery address that opens an album, and one of its photos when `photo` (0-based) is given. */
export function galleryHref(albumId: string | null, photo?: number | null, base?: string): string {
  const url = new URL(base ?? (typeof window !== 'undefined' ? window.location.href : 'http://localhost/galerie'));
  url.hash = '';
  if (albumId) url.searchParams.set('album', albumId);
  else url.searchParams.delete('album');
  if (albumId && photo !== null && photo !== undefined && photo >= 0) url.searchParams.set('photo', String(photo + 1));
  else url.searchParams.delete('photo');
  return `${url.pathname}${url.search}`;
}

/** Keeps the address bar on the open album (no history entry: Back and Esc close the dialogs natively). */
export function syncGalleryUrl(albumId: string | null, photo?: number | null): void {
  if (typeof window === 'undefined') return;
  const next = galleryHref(albumId, photo);
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(window.history.state, '', next);
  }
}

/** A `view-transition-name` that CSS accepts for any album id. */
export function transitionName(prefix: string, id: string): string {
  return `${prefix}-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}
