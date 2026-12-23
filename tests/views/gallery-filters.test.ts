import { describe, it, expect } from 'vitest';
import type { PhotoAlbum } from '@/app/types';
import {
  FEATURED_MAX,
  albumYears,
  albumsLabel,
  countByCategory,
  countByYear,
  cssEscape,
  featuredAlbums,
  filterAlbums,
  normalise,
} from '@/app/galerie/gallery-filters';

const album = (over: Partial<PhotoAlbum>): PhotoAlbum =>
  ({
    id: 'x',
    title: 'Sortie',
    year: 2025,
    category: 'Sorties',
    createdAt: '2025-01-01T00:00:00Z',
    photoCount: 0,
    ...over,
  }) as PhotoAlbum;

const albums = [
  album({ id: 'a', title: 'Boucle de Liège', year: 2025, category: 'Sorties', createdAt: '2025-05-01', photoCount: 12 }),
  album({ id: 'b', title: 'Stage Ardennes', year: 2024, category: 'Ardennes & Stages', createdAt: '2024-07-01', photoCount: 40, featured: true }),
  album({ id: 'c', title: 'Souper du club', year: 2025, category: 'Événements', createdAt: '2025-11-01', photoCount: 3, featured: true }),
  album({ id: 'd', title: 'Ancien', year: 2023, category: 'Autre' as never, createdAt: '2023-03-01' }),
];

const all = { year: 'all' as const, category: 'all', query: '', sortBy: 'recent' as const };

describe('gallery filters', () => {
  it('lists seasons newest first and counts albums by season and theme', () => {
    expect(albumYears(albums)).toEqual([2025, 2024, 2023]);
    expect(countByYear(albums).get(2025)).toBe(2);
    expect(countByCategory(albums)).toEqual({
      all: 4,
      Sorties: 1,
      'Ardennes & Stages': 1,
      Événements: 1,
      Équipements: 0,
    });
  });

  it('filters by season, theme and every search word, accents ignored', () => {
    expect(filterAlbums(albums, { ...all, year: 2025 }).map((a) => a.id)).toEqual(['c', 'a']);
    expect(filterAlbums(albums, { ...all, category: 'Événements' }).map((a) => a.id)).toEqual(['c']);
    expect(filterAlbums(albums, { ...all, query: '  liege boucle ' }).map((a) => a.id)).toEqual(['a']);
    expect(filterAlbums(albums, { ...all, query: 'eve' }).map((a) => a.id)).toEqual(['c']);
    expect(filterAlbums(albums, { ...all, query: 'liege stage' })).toEqual([]);
  });

  it('sorts newest, oldest or by photo count without touching the input', () => {
    const before = albums.map((a) => a.id);
    expect(filterAlbums(albums, all).map((a) => a.id)).toEqual(['c', 'a', 'b', 'd']);
    expect(filterAlbums(albums, { ...all, sortBy: 'oldest' }).map((a) => a.id)).toEqual(['d', 'b', 'a', 'c']);
    expect(filterAlbums(albums, { ...all, sortBy: 'photos' }).map((a) => a.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(albums.map((a) => a.id)).toEqual(before);
  });

  it('keeps the newest featured albums for the reel', () => {
    expect(featuredAlbums(albums).map((a) => a.id)).toEqual(['c', 'b']);
    const many = Array.from({ length: FEATURED_MAX + 3 }, (_, i) =>
      album({ id: `f${i}`, featured: true, createdAt: `2025-01-${String(i + 1).padStart(2, '0')}` })
    );
    expect(featuredAlbums(many)).toHaveLength(FEATURED_MAX);
  });

  it('formats labels and escapes selectors', () => {
    expect(albumsLabel(1)).toBe('1 album');
    expect(albumsLabel(3)).toBe('3 albums');
    expect(normalise('Événements à Liège')).toBe('evenements a liege');
    expect(cssEscape('a"b')).toMatch(/^a\\"b$/);
  });
});
