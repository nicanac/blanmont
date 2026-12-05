import { describe, it, expect } from 'vitest';
import { albumRideOptions, albumTraceOptions, readAlbumLink } from '@/app/lib/album-links';
import type { CalendarEvent } from '@/app/types';

const event = (over: Partial<CalendarEvent> & Pick<CalendarEvent, 'id' | 'isoDate'>): CalendarEvent => ({
  location: 'Blanmont',
  distances: '',
  departure: '',
  address: '',
  remarks: '',
  alternative: '',
  group: '',
  ...over,
});

describe('albumRideOptions', () => {
  it('lists the rides already ridden, latest first, with their catalogue traces', () => {
    const options = albumRideOptions(
      [
        event({ id: 'old', isoDate: '2025-03-01' }),
        event({ id: 'future', isoDate: '2026-12-20' }),
        event({
          id: 'ffbc',
          isoDate: '2026-11-15',
          gpxUrl: 'https://x/1.gpx',
          traceId: 't1',
          extraTraces: [
            { gpxUrl: 'https://x/2.gpx', traceId: 't2' },
            { gpxUrl: 'https://x/3.gpx', traceId: 't1' },
          ],
        }),
      ],
      '2026-12-05'
    );
    expect(options.map((o) => o.id)).toEqual(['ffbc', 'old']);
    expect(options[0].traceIds).toEqual(['t1', 't2']);
    expect(options[1].traceIds).toEqual([]);
  });
});

describe('albumTraceOptions', () => {
  it('sorts traces by display name and rounds the distance', () => {
    const options = albumTraceOptions(
      [
        { id: 'b', name: 'zoute boucle', distance: 72.44 },
        { id: 'a', name: 'Andenne', distance: 0 },
      ],
      (name) => name.charAt(0).toUpperCase() + name.slice(1)
    );
    expect(options).toEqual([
      { id: 'a', name: 'Andenne', distance: 0 },
      { id: 'b', name: 'Zoute boucle', distance: 72 },
    ]);
  });
});

describe('readAlbumLink', () => {
  it('keeps a link that is not sent, removes an empty one, stores an id', () => {
    expect(readAlbumLink(undefined, 'eventId')).toEqual({ ok: true });
    expect(readAlbumLink('', 'eventId')).toEqual({ ok: true, value: null });
    expect(readAlbumLink(null, 'traceId')).toEqual({ ok: true, value: null });
    expect(readAlbumLink(' event_123 ', 'eventId')).toEqual({ ok: true, value: 'event_123' });
  });

  it('refuses an id that is not an RTDB key', () => {
    expect(readAlbumLink('a/b', 'eventId')).toEqual({ ok: false, error: 'Identifiant de sortie invalide.' });
    expect(readAlbumLink(42, 'traceId')).toEqual({ ok: false, error: 'Identifiant de parcours invalide.' });
  });
});
