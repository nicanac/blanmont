import type { PhotoAlbum } from '../types';

/** Pure pieces of the gallery's search and filter table: constants, counts and the filtered list. */

export type SortKey = 'recent' | 'oldest' | 'photos';
export type YearFilter = number | 'all';

export const PAGE_SIZE = 18;
export const FEATURED_MAX = 8;
export const CATEGORIES = ['all', 'Sorties', 'Ardennes & Stages', 'Événements', 'Équipements'] as const;

export function albumsLabel(n: number): string {
  return `${n} ${n > 1 ? 'albums' : 'album'}`;
}

/** Lower case without accents, so « eve » finds « Événements » and « liege » finds « Liège ». */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** CSS.escape where it exists (all browsers), a safe fallback elsewhere (tests). */
export function cssEscape(value: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(value) : value.replace(/["\\]/g, '\\$&');
}

/** Seasons present in the archive, newest first. */
export function albumYears(albums: ReadonlyArray<PhotoAlbum>): number[] {
  const set = new Set<number>();
  albums.forEach((a) => set.add(a.year));
  return Array.from(set).sort((a, b) => b - a);
}

/** Number of albums per season. */
export function countByYear(albums: ReadonlyArray<PhotoAlbum>): Map<number, number> {
  const counts = new Map<number, number>();
  albums.forEach((a) => counts.set(a.year, (counts.get(a.year) ?? 0) + 1));
  return counts;
}

/** Number of albums per theme (`all` = every album; themes outside `CATEGORIES` are not counted). */
export function countByCategory(albums: ReadonlyArray<PhotoAlbum>): Record<string, number> {
  const counts: Record<string, number> = { all: albums.length };
  CATEGORIES.forEach((c) => c !== 'all' && (counts[c] = 0));
  albums.forEach((a) => {
    if (counts[a.category] !== undefined) counts[a.category]++;
  });
  return counts;
}

export interface AlbumFilters {
  year: YearFilter;
  category: string;
  query: string;
  sortBy: SortKey;
}

/** Albums matching the season, theme and every word of the search (accents ignored), sorted. */
export function filterAlbums(albums: ReadonlyArray<PhotoAlbum>, { year, category, query, sortBy }: AlbumFilters): PhotoAlbum[] {
  const words = normalise(query.trim());
  const filtered = albums.filter((album) => {
    if (year !== 'all' && album.year !== year) return false;
    if (category !== 'all' && album.category !== category) return false;
    if (words) {
      const haystack = normalise(`${album.title} ${album.description ?? ''} ${album.year} ${album.category}`);
      if (!words.split(/\s+/).every((word) => haystack.includes(word))) return false;
    }
    return true;
  });
  return filtered.sort((a, b) => {
    if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
    if (sortBy === 'photos') return (b.photoCount || 0) - (a.photoCount || 0);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** The newest featured albums, for the reel. */
export function featuredAlbums(albums: ReadonlyArray<PhotoAlbum>): PhotoAlbum[] {
  return albums
    .filter((a) => a.featured)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, FEATURED_MAX);
}
