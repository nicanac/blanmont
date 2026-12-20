import { describe, it, expect } from 'vitest';
import { eventAlbum, eventAlbums, takenOn } from '@/app/lib/event-albums';
import type { CalendarEvent, PhotoAlbum } from '@/app/types';

const ride = (id: string, isoDate: string): CalendarEvent => ({
  id,
  isoDate,
  location: 'Blanmont',
  distances: '',
  departure: '13h',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
});
const album = (over: Partial<PhotoAlbum> & Pick<PhotoAlbum, 'id'>): PhotoAlbum => ({
  title: over.id,
  description: '',
  year: 2026,
  category: 'Sorties',
  coverUrl: 'https://lh3.googleusercontent.com/pw/c',
  photoCount: 8,
  createdAt: '2026-01-01T10:00:00.000Z',
  ...over,
});

describe('takenOn', () => {
  it('matches the days between the first and last photo', () => {
    const a = { takenFrom: '2026-05-23', takenTo: '2026-05-24' };
    expect(takenOn(a, '2026-05-23')).toBe(true);
    expect(takenOn(a, '2026-05-24')).toBe(true);
    expect(takenOn(a, '2026-05-25')).toBe(false);
    expect(takenOn({ takenFrom: '2026-05-23' }, '2026-05-23')).toBe(true);
    expect(takenOn({}, '2026-05-23')).toBe(false);
  });
});

describe('eventAlbums', () => {
  const rides = [ride('sat', '2026-05-23'), ride('sun', '2026-05-24'), ride('later', '2026-06-06')];

  it('lists the albums linked to each ride', () => {
    const { linked } = eventAlbums(rides, [album({ id: 'a', eventId: 'later' }), album({ id: 'gone', eventId: 'deleted-ride' })]);
    expect(Object.keys(linked)).toEqual(['later']);
    expect(linked.later.map((a) => a.id)).toEqual(['a']);
  });

  it('offers an unlinked album to every ride of the days its photos were taken, by date only', () => {
    const { candidates } = eventAlbums(rides, [
      album({ id: 'weekend', title: 'Rien à voir avec Blanmont', takenFrom: '2026-05-23', takenTo: '2026-05-24' }),
      album({ id: 'undated', title: 'Sortie du 6 juin à Blanmont' }),
      album({ id: 'linked', takenFrom: '2026-06-06', eventId: 'sat' }),
    ]);
    expect(candidates.sat.map((a) => a.id)).toEqual(['weekend']);
    expect(candidates.sun.map((a) => a.id)).toEqual(['weekend']);
    expect(candidates.later).toBeUndefined();
  });

  it('sends the first photos of public albums only', () => {
    const images = Array.from({ length: 9 }, (_, i) => `https://lh3.googleusercontent.com/pw/p${i}`);
    expect(eventAlbum(album({ id: 'pub', isPublic: true, images })).images).toHaveLength(6);
    expect(eventAlbum(album({ id: 'priv', images })).images).toEqual([]);
    // The cover of a members-only album is a capability URL: it stays off the cached public page.
    expect(eventAlbum(album({ id: 'priv' })).coverUrl).toBe('');
    expect(eventAlbum(album({ id: 'pub', isPublic: true })).coverUrl).not.toBe('');
    expect(eventAlbum(album({ id: 'd', takenFrom: '2026-05-23' }))).toMatchObject({ takenFrom: '2026-05-23', takenTo: '2026-05-23' });
  });
});
