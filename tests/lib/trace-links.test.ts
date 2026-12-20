import { describe, it, expect } from 'vitest';
import {
  albumsForSheet,
  albumsForTrace,
  fold,
  placeWords,
  ridesForTrace,
  type TraceRides,
} from '@/app/lib/trace-links';
import type { CalendarEvent, PhotoAlbum } from '@/app/types';

const event = (over: Partial<CalendarEvent> & Pick<CalendarEvent, 'id' | 'isoDate'>): CalendarEvent => ({
  location: 'Blanmont',
  distances: '',
  departure: '8h30',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
  ...over,
});

const album = (over: Partial<PhotoAlbum> & Pick<PhotoAlbum, 'id' | 'title'>): PhotoAlbum => ({
  description: '',
  year: 2025,
  category: 'Sorties',
  coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
  photoCount: 12,
  createdAt: '2025-10-01T10:00:00.000Z',
  ...over,
});

const trace = { id: 'trace_huy', name: 'Blanmont - Mur de Huy - Andenne', start: 'Blanmont', end: 'Blanmont' };

describe('ridesForTrace', () => {
  const events = [
    event({ id: 'e1', isoDate: '2025-04-12', traceId: 'trace_huy', gpxUrl: 'https://x/1.gpx' }),
    event({ id: 'e2', isoDate: '2026-12-12', traceId: 'trace_huy', gpxUrl: 'https://x/1.gpx', group: 'Groupe A' }),
    event({ id: 'e3', isoDate: '2025-09-06', traceId: 'other', gpxUrl: 'https://x/2.gpx' }),
    // FFBC ride: this trace is the second group's.
    event({
      id: 'e4',
      isoDate: '2025-06-01',
      location: 'Rando de Viesville',
      traceId: 'other',
      gpxUrl: 'https://x/2.gpx',
      traceLabel: 'GR1',
      extraTraces: [{ label: 'GR2', gpxUrl: 'https://x/1.gpx', traceId: 'trace_huy' }],
    }),
    event({ id: 'e5', isoDate: '2026-12-05', traceId: 'trace_huy', gpxUrl: 'https://x/1.gpx' }),
  ];

  it('lists every ride with the trace, main or per-group, split around today', () => {
    const rides = ridesForTrace('trace_huy', events, '2026-12-05');
    expect(rides.upcoming.map((r) => r.id)).toEqual(['e5', 'e2']);
    expect(rides.past.map((r) => r.id)).toEqual(['e4', 'e1']);
  });

  it('names the group that rides the trace when the ride has several', () => {
    const rides = ridesForTrace('trace_huy', events, '2026-12-05');
    expect(rides.past.find((r) => r.id === 'e4')?.label).toBe('GR2');
    expect(rides.past.find((r) => r.id === 'e1')?.label).toBe('');
  });

  it('returns nothing for an unknown trace or rides without a date', () => {
    expect(ridesForTrace('nope', events, '2026-12-05')).toEqual({ upcoming: [], past: [] });
    expect(ridesForTrace('trace_huy', [event({ id: 'x', isoDate: '', traceId: 'trace_huy', gpxUrl: 'g' })], '2026-01-01')).toEqual({
      upcoming: [],
      past: [],
    });
  });
});

describe('placeWords', () => {
  it('keeps place names and drops route vocabulary, the club home and digits', () => {
    expect([...placeWords('Blanmont - Mur de Huy - Andenne (R085)', 'Saint-Hubert').keys()]).toEqual([
      'huy',
      'andenne',
      'hubert',
    ]);
  });

  it('folds accents and case', () => {
    expect(fold('Étalle-Hèvremont')).toBe('etalle hevremont');
    expect(placeWords('Hèvremont').get('hevremont')).toBe('Hèvremont');
  });
});

describe('albumsForTrace', () => {
  const rides: TraceRides = {
    upcoming: [],
    past: [
      { id: 'e1', isoDate: '2025-10-11', location: 'Blanmont', group: '', departure: '', distances: '', label: '' },
      { id: 'e0', isoDate: '2025-04-12', location: 'Blanmont', group: '', departure: '', distances: '', label: '' },
    ],
  };
  const created = (iso: string) => `album_${Date.parse(`${iso}T15:00:00Z`)}`;

  it('links albums naming the trace or a ride, and the trace’s own Google Photos album', () => {
    const albums = [
      album({ id: 'a-trace', title: 'Photos', traceId: 'trace_huy' }),
      album({ id: 'a-ride', title: 'Photos', eventId: 'e1' }),
      album({ id: 'a-link', title: 'Photos', externalAlbumUrl: 'https://photos.app.goo.gl/AbC/' }),
      album({ id: 'a-none', title: 'Photos' }),
    ];
    const result = albumsForTrace({
      trace: { ...trace, photoAlbumUrl: 'https://photos.app.goo.gl/abc' },
      rides,
      albums,
    });
    expect(result.linked.map((m) => m.album.id)).toEqual(['a-ride', 'a-trace', 'a-link']);
    expect(result.linked[0]).toMatchObject({ reasons: ['ride'], ride: { id: 'e1' } });
    expect(result.suggested).toEqual([]);
  });

  it('suggests albums sharing a place with the trace or its rides', () => {
    const result = albumsForTrace({
      trace,
      rides,
      albums: [
        album({ id: 'a-huy', title: 'A l’assaut du mur de Huy.' }),
        album({ id: 'a-other', title: 'Route inondée...' }),
        album({ id: 'a-blanmont', title: 'Toujours la bonne humeur chez le Blanmontois' }),
      ],
    });
    expect(result.suggested.map((m) => m.album.id)).toEqual(['a-huy']);
    expect(result.suggested[0]).toMatchObject({ reasons: ['place'], places: ['Huy'] });
  });

  it('suggests an album created in the admin within a week after a ride, never a migrated one', () => {
    const result = albumsForTrace({
      trace,
      rides,
      albums: [
        album({ id: created('2025-10-13'), title: 'Sortie automnale' }),
        album({ id: created('2025-10-30'), title: 'Trop tard' }),
        // Migrated: its createdAt is a placeholder, not a date to trust.
        album({ id: 'album-2025-001-x', title: 'Migré', createdAt: '2025-10-12T10:00:00.000Z' }),
      ],
    });
    expect(result.suggested.map((m) => m.album.title)).toEqual(['Sortie automnale']);
    expect(result.suggested[0]).toMatchObject({ reasons: ['date'], ride: { id: 'e1' } });
  });

  it('suggests an album whose photos were taken on a ride day, whatever its creation date', () => {
    const result = albumsForTrace({
      trace,
      rides,
      albums: [
        album({ id: 'album-2025-001-x', title: 'Sans lieu', takenFrom: '2025-04-12', takenTo: '2025-04-12' }),
        // Dated: its photos are of another day, so its creation day does not count.
        album({ id: created('2025-10-12'), title: 'Autre jour', takenFrom: '2025-09-01' }),
      ],
    });
    expect(result.suggested.map((m) => m.album.title)).toEqual(['Sans lieu']);
    expect(result.suggested[0]).toMatchObject({ reasons: ['date'], ride: { id: 'e0' } });
  });

  it('ranks place and date first and never suggests an album linked elsewhere', () => {
    const result = albumsForTrace({
      trace,
      rides,
      albums: [
        album({ id: 'a-place', title: 'Andenne sous le soleil' }),
        album({ id: created('2025-10-12'), title: 'Retour d’Andenne' }),
        album({ id: 'a-elsewhere', title: 'Huy encore', eventId: 'another-ride' }),
        album({ id: 'a-elsewhere-2', title: 'Huy toujours', traceId: 'another-trace' }),
      ],
    });
    expect(result.suggested.map((m) => m.album.title)).toEqual(['Retour d’Andenne', 'Andenne sous le soleil']);
  });

  it('caps the suggestions', () => {
    const albums = Array.from({ length: 8 }, (_, i) => album({ id: `a${i}`, title: `Huy ${i}` }));
    expect(albumsForTrace({ trace, rides, albums, maxSuggestions: 3 }).suggested).toHaveLength(3);
  });
});

describe('albumsForSheet', () => {
  it('sends only what a plate prints, and photos of public albums only', () => {
    const images = Array.from({ length: 9 }, (_, i) => `https://lh3.googleusercontent.com/pw/p${i}`);
    const sheet = albumsForSheet({
      linked: [
        { album: album({ id: 'pub', title: 'Public', isPublic: true, images, description: 'long' }), reasons: ['trace'], places: [] },
        { album: album({ id: 'priv', title: 'Privé', images }), reasons: ['trace'], places: [] },
      ],
      suggested: [],
    });
    expect(sheet.linked[0].album.images).toHaveLength(5);
    expect(sheet.linked[0].album.description).toBe('');
    expect(sheet.linked[1].album.images).toBeUndefined();
    expect(sheet.linked[1].album.isPublic).toBe(false);
    expect(sheet.linked[0].album.coverUrl).not.toBe('');
    expect(sheet.linked[1].album.coverUrl).toBe('');
  });
});
