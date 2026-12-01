import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enrichTraceFromSources, needsTraceEnrichment } from '@/app/lib/trace-enrichment';

const KOMOOT_HTML =
  '<html><head><meta property="og:image" content="https://tourpic-vector.maps.komoot.net/r/big/abc.jpg" /></head><body><script>' +
  `kmtBoot.setProps(${JSON.stringify(
    JSON.stringify({
      page: {
        _embedded: {
          tour: {
            id: 818637178,
            name: 'La typique',
            distance: 177_200,
            elevation_up: 2281,
            _embedded: {
              coordinates: {
                items: [
                  { lat: 50.3, lng: 5.05, alt: 240 },
                  { lat: 50.35, lng: 5.1, alt: 310 },
                  { lat: 50.4, lng: 5.15, alt: 265 },
                ],
              },
            },
          },
        },
      },
    })
  )});` +
  '</script></body></html>';

describe('trace-enrichment', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('detects traces missing geometry, profile, startCoords or usable photoUrl', () => {
    expect(
      needsTraceEnrichment({
        mapUrl: 'https://www.komoot.fr/tour/818637178?share_token=xyz',
        elevation: 2281,
      })
    ).toBe(true);

    expect(
      needsTraceEnrichment({
        mapUrl: 'https://connect.garmin.com/modern/course/422545302',
        photoUrl: '//static.garmincdn.com/com.garmin.connect/content/images/garmin-connect-fb2.gif',
      })
    ).toBe(true);

    expect(
      needsTraceEnrichment({
        mapUrl: 'https://www.komoot.fr/tour/818637178',
        elevation: 2281,
        direction: 'Nord',
        polyline: '_p~iF~ps|U_ulLnnqC',
        elevationProfile: [
          [0, 200],
          [10, 300],
        ],
        startCoords: [50.3, 5.05],
        bounds: [
          [50.2, 5.0],
          [50.4, 5.1],
        ],
        photoUrl: 'https://tourpic-vector.maps.komoot.net/r/big/abc.jpg',
      })
    ).toBe(false);
  });

  it('enriches polyline, elevationProfile, startCoords, bounds and photoUrl from Komoot tour HTML', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response(KOMOOT_HTML, { status: 200 }));

    const patch = await enrichTraceFromSources({
      mapUrl: 'https://www.komoot.fr/tour/818637178?ref=aso&share_token=tok',
      distance: 177,
      elevation: 2281,
    });

    expect(patch.polyline).toBeTruthy();
    expect(patch.elevationProfile).toHaveLength(3);
    expect(patch.startCoords).toEqual([50.3, 5.05]);
    expect(patch.bounds).toEqual([
      [50.3, 5.05],
      [50.4, 5.15],
    ]);
    expect(patch.photoUrl).toBe('https://tourpic-vector.maps.komoot.net/r/big/abc.jpg');
  });

  it('clears Garmin generic favicon photoUrl and computes startCoords/bounds locally from polyline', async () => {
    const patch = await enrichTraceFromSources(
      {
        polyline: '_p~iF~ps|U_ulLnnqC',
        photoUrl: '//static.garmincdn.com/com.garmin.connect/content/images/garmin-connect-fb2.gif',
      },
      { fetchRemote: false }
    );

    expect(patch.photoUrl).toBe('');
    expect(patch.startCoords).toEqual([38.5, -120.2]);
    expect(patch.bounds).toEqual([
      [38.5, -120.95],
      [40.7, -120.2],
    ]);
    expect(patch.direction).toBe('Nord');
  });

  it('preserves an explicit valid direction instead of overwriting it', async () => {
    const patch = await enrichTraceFromSources(
      {
        polyline: '_p~iF~ps|U_ulLnnqC',
        direction: 'Sud-Est',
      },
      { fetchRemote: false }
    );

    expect(patch.direction).toBeUndefined();
  });

  it('never throws when Komoot returns 403', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('Forbidden', { status: 403 }));
    const patch = await enrichTraceFromSources({
      mapUrl: 'https://www.komoot.fr/tour/999423013',
      elevation: 0,
    });
    expect(patch).toEqual({});
  });
});
