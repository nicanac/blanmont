import { describe, it, expect, vi, afterEach } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import {
  canDrawTraceRoute,
  decimate,
  extractKomootOgImage,
  garminCourseGpx,
  garminCourseId,
  gpxRoute,
  komootTourGpx,
  komootTourId,
  fetchKomootTourGpx,
  MAX_PREVIEW_POINTS,
  parseGarminCourse,
  parseKomootTour,
  resolveTraceRoute,
  withTraceRoutes,
} from '@/app/lib/trace-route';

/** A Garmin course embed page: the course sits in the Next.js flight payload, JSON-escaped. */
function garminEmbed(course: Record<string, unknown> | null): string {
  const flight = course
    ? `6:["$","$L13",null,{"course":${JSON.stringify(course)},"locale":"fr-FR"}]\n`
    : '6:["$","$L13",null,{"error":"not found"}]\n';
  return [
    '<!DOCTYPE html><html><head><title>Garmin Connect</title></head><body>',
    `<script>self.__next_f.push([1,${JSON.stringify('1:"$Sreact.fragment"\n')}])</script>`,
    `<script>self.__next_f.push([1,${JSON.stringify(flight)}])</script>`,
    '</body></html>',
  ].join('');
}

const COURSE = {
  courseId: 532374522,
  courseName: 'NordEst_Tirlemont_105km',
  firstName: 'owner-first-name',
  displayName: 'owner-handle',
  distanceMeter: 104694.88,
  elevationGainMeter: 523.28,
  description: 'Text with "quotes" and {braces}',
  geoPoints: [
    { latitude: 50.6232, longitude: 4.6424, elevation: 123.7 },
    { latitude: 50.7, longitude: 4.8, elevation: 110 },
    { latitude: 50.6232, longitude: 4.6424, elevation: 123.7 },
  ],
};

/** A Komoot tour page: the app boots with the tour as JSON inside a JS string, `kmtBoot.setProps`. */
function komootPage(tour: Record<string, unknown> | null): string {
  const props = tour ? { page: { _embedded: { tour } } } : { page: { error: 'not found' } };
  return (
    '<!DOCTYPE html><html><head><title>komoot</title></head><body><script>' +
    `kmtBoot.setProps(${JSON.stringify(JSON.stringify(props))});` +
    '</script></body></html>'
  );
}

const KOMOOT_TOUR = {
  id: 968833009,
  name: 'Sortie à vélo',
  distance: 134_320.4,
  elevation_up: 1295.3,
  creator: { username: 'tour-owner-handle', display_name: 'Tour Owner' },
  _embedded: {
    coordinates: {
      items: [
        { lat: 50.6232, lng: 4.6424, alt: 123.7, t: 0 },
        { lat: 50.7, lng: 4.8, alt: 110, t: 1200 },
        { lat: 50.6232, lng: 4.6424, alt: 123.7, t: 2400 },
      ],
    },
  },
};

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Blanmont">
  <trk><name>Boucle de la Thyle</name>
    <trkseg>
      <trkpt lat="50.6094" lon="4.6833"><ele>100</ele></trkpt>
      <trkpt lat="50.6194" lon="4.6833"><ele>150</ele></trkpt>
    </trkseg>
  </trk>
</gpx>`;

const textResponse = (body: string, ok = true): Response =>
  ({
    ok,
    status: ok ? 200 : 404,
    headers: new Headers(),
    body: null,
    text: () => Promise.resolve(body),
  }) as unknown as Response;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('garminCourseId', () => {
  it('reads the id of every Garmin Connect course link shape', () => {
    expect(garminCourseId('https://connect.garmin.com/modern/course/474346489')).toBe('474346489');
    expect(garminCourseId('https://connect.garmin.com/app/course/532374522')).toBe('532374522');
    expect(garminCourseId('https://connect.garmin.com/app/course/532374522/')).toBe('532374522');
    expect(garminCourseId('https://connect.garmin.com/modern/course/embed/12')).toBe('12');
    expect(garminCourseId('https://connect.garmin.com/embed/course/34?x=1')).toBe('34');
  });

  it('ignores other hosts, activities and broken URLs', () => {
    expect(garminCourseId('https://connect.garmin.com/modern/activity/123')).toBeNull();
    expect(garminCourseId('https://evil.example/connect.garmin.com/course/1')).toBeNull();
    expect(garminCourseId('https://connect.garmin.com.evil.example/app/course/1')).toBeNull();
    expect(garminCourseId('https://www.strava.com/routes/1')).toBeNull();
    expect(garminCourseId('not a url')).toBeNull();
  });
});

describe('decimate', () => {
  it('keeps short tracks as they are', () => {
    expect(decimate([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });

  it('keeps at most max points, first and last included', () => {
    const points = Array.from({ length: 3916 }, (_, i) => i);
    const kept = decimate(points);
    expect(kept).toHaveLength(MAX_PREVIEW_POINTS);
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(3915);
  });
});

describe('parseGarminCourse', () => {
  it('reads the name, distance, elevation gain and track of the course', () => {
    const route = parseGarminCourse(garminEmbed(COURSE));
    expect(route).not.toBeNull();
    expect(route!.name).toBe('NordEst Tirlemont 105km');
    expect(route!.distanceKm).toBeCloseTo(104.69488);
    expect(route!.elevationM).toBe(523);
    expect(polylineCodec.decode(route!.polyline)).toEqual([
      [50.6232, 4.6424],
      [50.7, 4.8],
      [50.6232, 4.6424],
    ]);
  });

  it('never exposes the course owner', () => {
    const route = parseGarminCourse(garminEmbed(COURSE));
    expect(JSON.stringify(route)).not.toMatch(/owner/);
  });

  it('returns null for a private or unknown course', () => {
    expect(parseGarminCourse(garminEmbed(null))).toBeNull();
    expect(parseGarminCourse('<html><body>Sign in</body></html>')).toBeNull();
  });

  it('returns null when the course has no usable track or distance', () => {
    expect(parseGarminCourse(garminEmbed({ ...COURSE, geoPoints: [] }))).toBeNull();
    expect(parseGarminCourse(garminEmbed({ ...COURSE, distanceMeter: null }))).toBeNull();
  });

  it('leaves the elevation out when Garmin has none', () => {
    const route = parseGarminCourse(garminEmbed({ ...COURSE, elevationGainMeter: null }));
    expect(route!.elevationM).toBeUndefined();
  });
});

describe('gpxRoute', () => {
  it('reads the track name, length, elevation gain and points', () => {
    const route = gpxRoute(GPX);
    expect(route!.name).toBe('Boucle de la Thyle');
    expect(route!.distanceKm).toBeCloseTo(1.112, 2);
    expect(route!.elevationM).toBe(50);
    expect(polylineCodec.decode(route!.polyline)).toEqual([
      [50.6094, 4.6833],
      [50.6194, 4.6833],
    ]);
  });

  it('leaves the elevation out of a track without <ele>', () => {
    const route = gpxRoute(GPX.replace(/<ele>\d+<\/ele>/g, ''));
    expect(route!.elevationM).toBeUndefined();
  });

  it('returns null for a file without track or that does not parse', () => {
    expect(gpxRoute('<gpx version="1.1"></gpx>')).toBeNull();
    expect(gpxRoute('<gpx><trk>')).toBeNull();
  });
});

describe('resolveTraceRoute', () => {
  it('reads a Garmin course from its public embed page', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse(garminEmbed(COURSE)));
    vi.stubGlobal('fetch', fetchMock);

    const route = await resolveTraceRoute('https://connect.garmin.com/app/course/532374522');
    expect(route!.name).toBe('NordEst Tirlemont 105km');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://connect.garmin.com/embed/course/532374522');
  });

  it('downloads and parses a direct GPX file', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse(GPX));
    vi.stubGlobal('fetch', fetchMock);

    const route = await resolveTraceRoute('https://example.org/thyle.gpx');
    expect(route!.distanceKm).toBeCloseTo(1.112, 2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://example.org/thyle.gpx');
  });

  it('reads a Komoot tour from its public page, keeping the share token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse(komootPage(KOMOOT_TOUR)));
    vi.stubGlobal('fetch', fetchMock);

    const route = await resolveTraceRoute(
      'https://www.komoot.com/fr-fr/tour/968833009?share_token=abc&ref=wtd'
    );
    expect(route!.distanceKm).toBeCloseTo(134.3204, 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://www.komoot.com/tour/968833009?share_token=abc');
  });

  it('does not fetch Strava pages, other Komoot links, nor private hosts', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await resolveTraceRoute('https://www.strava.com/routes/1')).toBeNull();
    expect(await resolveTraceRoute('https://www.komoot.com/user/123')).toBeNull();
    expect(await resolveTraceRoute('http://www.komoot.com/tour/1234567')).toBeNull();
    expect(await resolveTraceRoute('https://komoot.evil.example/tour/1234567')).toBeNull();
    expect(await resolveTraceRoute('https://192.168.1.1/x.gpx')).toBeNull();
    expect(await resolveTraceRoute('http://example.org/x.gpx')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the link (null) when the source fails, without throwing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(textResponse('', false)));
    expect(await resolveTraceRoute('https://connect.garmin.com/app/course/1')).toBeNull();
    // A blocked Komoot page (403) is a link only, not an error.
    expect(await resolveTraceRoute('https://www.komoot.com/tour/1')).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    expect(await resolveTraceRoute('https://connect.garmin.com/app/course/1')).toBeNull();
    expect(await resolveTraceRoute('https://example.org/x.gpx')).toBeNull();
  });
});

describe('withTraceRoutes', () => {
  it('adds the route to each trace, null when it cannot be drawn', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(textResponse(garminEmbed(COURSE))));
    const traces = await withTraceRoutes([
      { isoDate: '2026-11-28', url: 'https://connect.garmin.com/app/course/532374522' },
      { isoDate: '2026-11-29', url: 'https://www.strava.com/routes/1' },
    ]);
    expect(traces[0].isoDate).toBe('2026-11-28');
    expect(traces[0].route?.name).toBe('NordEst Tirlemont 105km');
    expect(traces[1].route).toBeNull();
  });
});

describe('garminCourseGpx (#246)', () => {
  it('writes every course point with its elevation, named after the course', () => {
    const course = garminCourseGpx(garminEmbed(COURSE));
    expect(course!.name).toBe('NordEst Tirlemont 105km');
    expect(course!.gpx).toContain('<name>NordEst Tirlemont 105km</name>');
    expect(course!.gpx.match(/<trkpt /g)).toHaveLength(3);
    expect(course!.gpx).toContain('<trkpt lat="50.7" lon="4.8"><ele>110</ele></trkpt>');
  });

  it('never writes the owner', () => {
    expect(garminCourseGpx(garminEmbed(COURSE))!.gpx).not.toContain('owner');
  });

  it('is null when the page has no course or too few points', () => {
    expect(garminCourseGpx(garminEmbed(null))).toBeNull();
    expect(garminCourseGpx(garminEmbed({ ...COURSE, geoPoints: [COURSE.geoPoints[0]] }))).toBeNull();
  });
});

describe('komootTourId', () => {
  it('reads the id of every Komoot tour link shape', () => {
    expect(komootTourId('https://www.komoot.com/tour/968833009')).toBe('968833009');
    expect(komootTourId('https://www.komoot.com/fr-fr/tour/968833009?share_token=x')).toBe('968833009');
    expect(komootTourId('https://www.komoot.fr/tour/968833009/')).toBe('968833009');
    expect(komootTourId('https://komoot.com/de-de/tour/5')).toBe('5');
  });

  it('ignores other hosts, other Komoot pages, plain http and broken URLs', () => {
    expect(komootTourId('https://www.komoot.com/user/12')).toBeNull();
    expect(komootTourId('https://www.komoot.com/tour/12/download')).toBeNull();
    expect(komootTourId('https://evil.example/komoot.com/tour/1')).toBeNull();
    expect(komootTourId('https://komoot.com.evil.example/tour/1')).toBeNull();
    expect(komootTourId('http://www.komoot.com/tour/1')).toBeNull();
    expect(komootTourId('not a url')).toBeNull();
  });
});

describe('parseKomootTour', () => {
  it('reads the name, distance, climb and track of the tour', () => {
    const route = parseKomootTour(komootPage(KOMOOT_TOUR))!;
    expect(route.name).toBe('Sortie à vélo');
    expect(route.distanceKm).toBeCloseTo(134.3204, 3);
    expect(route.elevationM).toBe(1295);
    const points = polylineCodec.decode(route.polyline);
    expect(points).toHaveLength(3);
    expect(points[1][0]).toBeCloseTo(50.7, 4);
    expect(points[1][1]).toBeCloseTo(4.8, 4);
  });

  it('never exposes the tour owner', () => {
    expect(JSON.stringify(parseKomootTour(komootPage(KOMOOT_TOUR)))).not.toContain('owner');
  });

  it('measures the track itself when the page gives no distance, and skips an absent climb', () => {
    const route = parseKomootTour(
      komootPage({ ...KOMOOT_TOUR, distance: undefined, elevation_up: undefined })
    )!;
    expect(route.distanceKm).toBeCloseTo(28.02, 1); // haversine length of the 3 points
    expect(route.elevationM).toBeUndefined();
  });

  it('returns null for a private or blocked page, or a tour without usable track', () => {
    expect(parseKomootTour(komootPage(null))).toBeNull();
    expect(parseKomootTour('<html>403 Forbidden</html>')).toBeNull();
    expect(parseKomootTour('<script>kmtBoot.setProps("not json");</script>')).toBeNull();
    expect(
      parseKomootTour(komootPage({ ...KOMOOT_TOUR, _embedded: { coordinates: { items: [{ lat: 50, lng: 4 }] } } }))
    ).toBeNull();
  });
});

describe('komootTourGpx', () => {
  it('writes every tour point with its altitude, named after the tour', () => {
    const tour = komootTourGpx(komootPage(KOMOOT_TOUR))!;
    expect(tour.name).toBe('Sortie à vélo');
    expect(tour.gpx).toContain('<name>Sortie à vélo</name>');
    expect(tour.gpx.match(/<trkpt /g)).toHaveLength(3);
    expect(tour.gpx).toContain('<trkpt lat="50.7" lon="4.8"><ele>110</ele></trkpt>');
  });

  it('never writes the owner, and is null without a readable tour', () => {
    expect(komootTourGpx(komootPage(KOMOOT_TOUR))!.gpx).not.toContain('owner');
    expect(komootTourGpx(komootPage(null))).toBeNull();
  });
});

describe('fetchKomootTourGpx', () => {
  it('downloads the tour page and builds the GPX', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse(komootPage(KOMOOT_TOUR)));
    vi.stubGlobal('fetch', fetchMock);
    const tour = await fetchKomootTourGpx('https://www.komoot.com/tour/968833009?share_token=abc');
    expect(tour!.gpx).toContain('<trkpt');
    expect(fetchMock.mock.calls[0][0]).toBe('https://www.komoot.com/tour/968833009?share_token=abc');
  });

  it('is null for another source, and when Komoot refuses the page, without throwing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('', false));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchKomootTourGpx('https://www.strava.com/routes/1')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await fetchKomootTourGpx('https://www.komoot.com/tour/1')).toBeNull();
  });

  it('decodes HTML &amp; entities in Komoot og:image URLs', () => {
    expect(
      extractKomootOgImage(
        '<meta property="og:image" content="https://tourpic-vector.maps.komoot.net/r/big/x?width=768&amp;height=576&amp;crop=true" />'
      )
    ).toBe('https://tourpic-vector.maps.komoot.net/r/big/x?width=768&height=576&crop=true');
  });
});

describe('canDrawTraceRoute (map placeholder while the route streams in)', () => {
  it('is true for the links the server draws: Garmin course, Komoot tour, GPX file', () => {
    expect(canDrawTraceRoute('https://connect.garmin.com/app/course/532374522')).toBe(true);
    expect(canDrawTraceRoute('https://www.komoot.com/fr-fr/tour/123456')).toBe(true);
    expect(canDrawTraceRoute('https://res.cloudinary.com/x/raw/upload/boucle.gpx')).toBe(true);
  });

  it('is false for links that stay links (Strava, a Garmin activity, plain http)', () => {
    expect(canDrawTraceRoute('https://www.strava.com/routes/3301234')).toBe(false);
    expect(canDrawTraceRoute('https://connect.garmin.com/modern/activity/123')).toBe(false);
    expect(canDrawTraceRoute('http://example.com/boucle.gpx')).toBe(false);
  });
});
