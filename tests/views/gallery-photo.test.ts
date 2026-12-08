import { describe, it, expect } from 'vitest';
import {
  albumImages,
  albumVideos,
  canSeeAlbum,
  galleryHref,
  photoLabel,
  photoSrc,
  transitionName,
  videoSrc,
} from '@/app/galerie/photo';
import type { PhotoAlbum } from '@/app/types';

const G = 'https://lh3.googleusercontent.com/pw/AP1GczOAUj4R16xPOhkrMyhLSNBBZgMyVLjr';

const album = (over: Partial<PhotoAlbum> = {}): PhotoAlbum => ({
  id: 'a',
  title: 'T',
  description: '',
  year: 2026,
  category: 'Sorties',
  coverUrl: `${G}cover`,
  photoCount: 2,
  createdAt: '2026-01-01T00:00:00Z',
  ...over,
});

describe('photoSrc (Google Photos sizes)', () => {
  it('adds a width to a bare Google Photos address', () => {
    expect(photoSrc(G, 480)).toBe(`${G}=w480`);
  });

  it('replaces a size the address already carries', () => {
    expect(photoSrc(`${G}=w400-h300-c`, 2048)).toBe(`${G}=w2048`);
  });

  it('keeps the query string and rounds the width', () => {
    expect(photoSrc(`${G}?authuser=0`, 799.6)).toBe(`${G}=w800?authuser=0`);
  });

  it('leaves other hosts, empty and malformed addresses alone', () => {
    expect(photoSrc('https://images.unsplash.com/photo-1.jpg?w=10', 480)).toBe('https://images.unsplash.com/photo-1.jpg?w=10');
    expect(photoSrc('/images/local.jpg', 480)).toBe('/images/local.jpg');
    expect(photoSrc('', 480)).toBe('');
  });

  it('does not take a host that only ends like Google for Google', () => {
    expect(photoSrc('https://evilgoogleusercontent.com/x', 480)).toBe('https://evilgoogleusercontent.com/x');
  });
});

describe('album helpers', () => {
  it('falls back to the cover when an album has no photo list', () => {
    expect(albumImages(album())).toEqual([`${G}cover`]);
    expect(albumImages(album({ images: [] }))).toEqual([`${G}cover`]);
    expect(albumImages(album({ images: ['x', 'y'] }))).toEqual(['x', 'y']);
    expect(albumImages(null)).toEqual([]);
  });

  it('opens public albums to everyone and the others to members only', () => {
    expect(canSeeAlbum(album({ isPublic: true }), false)).toBe(true);
    expect(canSeeAlbum(album({ isPublic: false }), false)).toBe(false);
    expect(canSeeAlbum(album(), false)).toBe(false);
    expect(canSeeAlbum(album({ isPublic: false }), true)).toBe(true);
  });

  it('pluralises the photo count', () => {
    expect(photoLabel(0)).toBe('0 photo');
    expect(photoLabel(1)).toBe('1 photo');
    expect(photoLabel(2)).toBe('2 photos');
  });
});

describe('galleryHref', () => {
  const base = 'https://blanmont.vercel.app/galerie?utm=x#top';

  it('names the album and the photo (1-based), keeping other parameters', () => {
    expect(galleryHref('alb-1', 0, base)).toBe('/galerie?utm=x&album=alb-1&photo=1');
    expect(galleryHref('alb-1', null, base)).toBe('/galerie?utm=x&album=alb-1');
  });

  it('drops album and photo when nothing is open', () => {
    expect(galleryHref(null, 3, 'https://x.test/galerie?album=a&photo=4')).toBe('/galerie');
  });

  it('encodes ids', () => {
    expect(galleryHref('a b&c', undefined, base)).toBe('/galerie?utm=x&album=a+b%26c');
  });
});

describe('transitionName', () => {
  it('turns any id into a CSS identifier', () => {
    expect(transitionName('album', 'album_17.2/x y')).toBe('album-album_17_2_x_y');
  });
});

describe('videoSrc (Google Photos video files)', () => {
  it('asks for the 720p MP4 or the 360p one', () => {
    expect(videoSrc(G, 'hd')).toBe(`${G}=m22`);
    expect(videoSrc(G, 'sd')).toBe(`${G}=m18`);
  });

  it('replaces the size the poster address carries', () => {
    expect(videoSrc(`${G}=w480`, 'hd')).toBe(`${G}=m22`);
  });

  it('leaves other hosts and empty addresses alone', () => {
    expect(videoSrc('/videos/ride.mp4', 'hd')).toBe('/videos/ride.mp4');
    expect(videoSrc('', 'sd')).toBe('');
  });
});

describe('albumVideos', () => {
  it('is the set of addresses the album marks as videos', () => {
    expect([...albumVideos(album({ videos: [`${G}clip`] }))]).toEqual([`${G}clip`]);
  });

  it('is empty for an album without videos, or none', () => {
    expect(albumVideos(album()).size).toBe(0);
    expect(albumVideos(null).size).toBe(0);
  });
});
