import { describe, it, expect, vi, afterEach } from 'vitest';
import { placeNameAt, prefillTraceFromLink } from '@/app/lib/trace-link-prefill';
import {
  extractFirstUrl,
  guessTraceLinkSource,
  joinFrench,
  prefilledFieldLabels,
  todayInBrussels,
} from '@/app/features/admin/trace-link';

/** A Garmin course embed page: the course sits in the Next.js flight payload, JSON-escaped. */
function garminEmbed(course: Record<string, unknown>): string {
  const flight = `6:["$","$L13",null,{"course":${JSON.stringify(course)},"locale":"fr-FR"}]\n`;
  return [
    '<!DOCTYPE html><html><head><title>Garmin Connect</title></head><body>',
    `<script>self.__next_f.push([1,${JSON.stringify(flight)}])</script>`,
    '</body></html>',
  ].join('');
}

/** A Komoot tour page: the app boots with the tour as JSON inside a JS string. */
function komootPage(tour: Record<string, unknown>, ogImage?: string): string {
  const props = { page: { _embedded: { tour } } };
  const meta = ogImage ? `<meta property="og:image" content="${ogImage}" />` : '';
  return (
    `<!DOCTYPE html><html><head><title>komoot</title>${meta}</head><body><script>` +
    `kmtBoot.setProps(${JSON.stringify(JSON.stringify(props))});` +
    '</script></body></html>'
  );
}

/** A loop from Blanmont out to the north-east and back. */
const LOOP = [
  { latitude: 50.6232, longitude: 4.6424, elevation: 123.7 },
  { latitude: 50.7, longitude: 4.8, elevation: 110 },
  { latitude: 50.6233, longitude: 4.6425, elevation: 123.7 },
];

const COURSE = {
  courseId: 532374522,
  courseName: 'NordEst_Tirlemont_105km',
  displayName: 'owner-handle',
  description: 'Café à Tirlemont',
  distanceMeter: 104694.88,
  elevationGainMeter: 523.28,
  activityTypePk: 10,
  geoPoints: LOOP,
};

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Blanmont">
  <trk><name>Boucle de la Thyle</name>
    <trkseg>
      <trkpt lat="50.6232" lon="4.6424"><ele>100</ele></trkpt>
      <trkpt lat="50.4" lon="4.6424"><ele>150</ele></trkpt>
    </trkseg>
  </trk>
</gpx>`;

const html = (body: string, status = 200) => new Response(body, { status });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const place = (village: string) => json({ name: village, address: { village } });

/** fetch stub routing by host; Nominatim answers `places` in order. */
function stubFetch(routes: { source?: (url: string) => Response | Promise<Response>; places?: string[] }) {
  const places = [...(routes.places ?? [])];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('https://nominatim.openstreetmap.org/')) {
      const next = places.shift();
      return next ? place(next) : json({}, 500);
    }
    if (routes.source) return routes.source(url);
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const nominatimCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('nominatim'));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prefillTraceFromLink — Garmin Connect course', () => {
  it('fills every field the course gives, start and end from one lookup for a loop', async () => {
    const fetchMock = stubFetch({ source: () => html(garminEmbed(COURSE)), places: ['Blanmont'] });

    const result = await prefillTraceFromLink('https://connect.garmin.com/app/course/532374522');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const p = result.prefill;
    expect(p).toMatchObject({
      source: 'garmin',
      url: 'https://connect.garmin.com/app/course/532374522',
      name: 'NordEst Tirlemont 105km',
      distanceKm: 104.7,
      elevationM: 523,
      direction: 'North-East',
      start: 'Blanmont',
      end: 'Blanmont',
      surfaceType: 'route',
      note: 'Café à Tirlemont',
    });
    expect(p.sourceName).toBeUndefined();
    expect(p.gpxLink).toBeUndefined();
    expect(p.polyline).toBeTruthy();
    expect(p.gpxContent).toContain('<trkpt lat="50.7" lon="4.8"><ele>110</ele></trkpt>');
    // Never the owner of the course.
    expect(JSON.stringify(p)).not.toContain('owner');

    expect(String(fetchMock.mock.calls[0][0])).toBe('https://connect.garmin.com/embed/course/532374522');
    const lookups = nominatimCalls(fetchMock);
    expect(lookups).toHaveLength(1);
    expect(lookups[0]).toContain('zoom=14');
    expect(lookups[0]).toContain('accept-language=fr');
    expect(lookups[0]).toContain('lat=50.623');
  });

  it('replaces an id-like name and keeps the original for the admin', async () => {
    stubFetch({ source: () => html(garminEmbed({ ...COURSE, courseName: 'COURSE_440063455' })), places: ['Blanmont'] });

    const result = await prefillTraceFromLink('https://connect.garmin.com/modern/course/440063455');

    expect(result.ok && result.prefill.name).toBe('Parcours Nord-Est · 105 km');
    expect(result.ok && result.prefill.sourceName).toBe('COURSE 440063455');
  });

  it('looks up start and end apart on a point-to-point route', async () => {
    const oneWay = [LOOP[0], { latitude: 50.8, longitude: 4.93, elevation: 40 }];
    const fetchMock = stubFetch({
      source: () => html(garminEmbed({ ...COURSE, geoPoints: oneWay })),
      places: ['Blanmont', 'Tirlemont'],
    });

    const result = await prefillTraceFromLink('https://connect.garmin.com/app/course/1');

    expect(result.ok && [result.prefill.start, result.prefill.end]).toEqual(['Blanmont', 'Tirlemont']);
    expect(nominatimCalls(fetchMock)).toHaveLength(2);
  });

  it('leaves start and end empty when OpenStreetMap does not answer', async () => {
    stubFetch({ source: () => html(garminEmbed(COURSE)), places: [] });

    const result = await prefillTraceFromLink('https://connect.garmin.com/app/course/532374522');

    expect(result.ok).toBe(true);
    expect(result.ok && result.prefill.start).toBeUndefined();
    expect(result.ok && result.prefill.end).toBeUndefined();
  });

  it('explains a private or missing course', async () => {
    stubFetch({ source: () => html('Forbidden', 403) });

    const result = await prefillTraceFromLink('https://connect.garmin.com/app/course/9');

    expect(result).toMatchObject({ ok: false, reason: 'unreadable' });
    expect(!result.ok && result.error).toMatch(/Tout le monde/);
  });

  it('points an activity link to the course instead, without fetching', async () => {
    const fetchMock = stubFetch({});

    const result = await prefillTraceFromLink('https://connect.garmin.com/modern/activity/123456');

    expect(result).toMatchObject({ ok: false, reason: 'garmin-activity' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('prefillTraceFromLink — Komoot tour', () => {
  const TOUR = {
    name: 'Les Ardennes brabançonnes',
    distance: 84_320,
    elevation_up: 612.4,
    sport: 'mtb_easy',
    _embedded: {
      coordinates: {
        items: [
          { lat: 50.6232, lng: 4.6424, alt: 123 },
          { lat: 50.5, lng: 4.6, alt: 150 },
          { lat: 50.6232, lng: 4.6424, alt: 123 },
        ],
      },
    },
  };

  it('reads name, stats, terrain and cover photo from a shared tour', async () => {
    const fetchMock = stubFetch({
      source: () => html(komootPage(TOUR, 'https://tourpic-vector.maps.komoot.net/r/big/x?width=768&amp;height=576')),
      places: ['Blanmont'],
    });

    const result = await prefillTraceFromLink(
      'Regarde ce tour sur komoot : https://www.komoot.com/fr-fr/tour/968833009?share_token=abc&ref=wtd'
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prefill).toMatchObject({
      source: 'komoot',
      url: 'https://www.komoot.com/fr-fr/tour/968833009?share_token=abc&ref=wtd',
      name: 'Les Ardennes brabançonnes',
      distanceKm: 84.3,
      elevationM: 612,
      direction: 'South',
      surfaceType: 'gravel',
      photoLink: 'https://tourpic-vector.maps.komoot.net/r/big/x?width=768&height=576',
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://www.komoot.com/tour/968833009?share_token=abc');
  });

  it('asks for the share link when Komoot refuses the page', async () => {
    stubFetch({ source: () => html('komoot: 403 Forbidden', 403) });

    const result = await prefillTraceFromLink('https://www.komoot.com/tour/968833009');

    expect(result).toMatchObject({ ok: false, reason: 'unreadable' });
    expect(!result.ok && result.error).toMatch(/share_token/);
  });
});

describe('prefillTraceFromLink — Strava activity', () => {
  const ACTIVITY = {
    id: 42,
    name: 'Morning Ride',
    distance: 61_230,
    total_elevation_gain: 410,
    sport_type: 'GravelRide',
    start_date: '2026-11-28T07:10:00Z',
    start_date_local: '2026-11-28T08:10:00Z',
    description: 'Boue après Mont-Saint-Guibert',
    // Blanmont → south-east → back
    map: { id: 'a42', summary_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
    photos: { primary: null, count: 0 },
    total_photo_count: 0,
  };

  it('needs the club Strava connection, without fetching', async () => {
    const fetchMock = stubFetch({});

    const result = await prefillTraceFromLink('https://www.strava.com/activities/42');

    expect(result).toMatchObject({ ok: false, reason: 'strava-auth' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the activity with the club token: date, terrain, description, line but no GPX', async () => {
    const fetchMock = stubFetch({ source: () => json(ACTIVITY), places: ['Blanmont', 'Ottignies'] });

    const result = await prefillTraceFromLink('https://www.strava.com/activities/42', { stravaToken: 'tok' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prefill).toMatchObject({
      source: 'strava',
      date: '2026-11-28',
      distanceKm: 61.2,
      elevationM: 410,
      surfaceType: 'gravel',
      note: 'Boue après Mont-Saint-Guibert',
    });
    // « Morning Ride » says nothing about the route.
    expect(result.prefill.name).toMatch(/^Parcours /);
    expect(result.prefill.sourceName).toBe('Morning Ride');
    expect(result.prefill.polyline).toBeTruthy();
    expect(result.prefill.gpxContent).toBeUndefined();
    const [stravaUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(stravaUrl).toBe('https://www.strava.com/api/v3/activities/42');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });
});

describe('prefillTraceFromLink — GPX link and refusals', () => {
  it('reads a direct .gpx link, keeps the file and the download link', async () => {
    stubFetch({ source: () => html(GPX), places: ['Blanmont', 'Gembloux'] });

    const result = await prefillTraceFromLink('https://example.org/files/thyle.gpx');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prefill).toMatchObject({
      source: 'gpx',
      name: 'Boucle de la Thyle',
      gpxLink: 'https://example.org/files/thyle.gpx',
      gpxContent: GPX,
      elevationM: 50,
      direction: 'South',
      start: 'Blanmont',
      end: 'Gembloux',
    });
  });

  it('refuses a page that is no GPX', async () => {
    stubFetch({ source: () => html('<html><body>Hello</body></html>') });

    const result = await prefillTraceFromLink('https://example.org/route');

    expect(result).toMatchObject({ ok: false, reason: 'unsupported' });
  });

  it('never fetches private hosts, plain http or other web pages', async () => {
    const fetchMock = stubFetch({});

    expect(await prefillTraceFromLink('https://127.0.0.1/a.gpx')).toMatchObject({ ok: false, reason: 'unsupported' });
    expect(await prefillTraceFromLink('https://www.strava.com/routes/1')).toMatchObject({ ok: false, reason: 'strava-route' });
    expect(await prefillTraceFromLink('https://drive.google.com/file/d/abc/view')).toMatchObject({ ok: false, reason: 'blocked-link' });
    expect(await prefillTraceFromLink('http://example.org/a.gpx')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await prefillTraceFromLink('pas un lien')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resolves strava.app.link short links before routing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://www.strava.com/routes/1' },
        })
      )
    );
    expect(await prefillTraceFromLink('https://strava.app.link/abc')).toMatchObject({
      ok: false,
      reason: 'strava-route',
    });
  });
});

describe('placeNameAt', () => {
  it('prefers the village over the merged municipality', async () => {
    stubFetch({});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ name: 'Place de la Féchère', address: { village: 'Blanmont', city_district: 'Chastre' } }))
    );
    expect(await placeNameAt(50.6231, 4.6422)).toBe('Blanmont');
  });

  it('is undefined when the service fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await placeNameAt(50.6231, 4.6422)).toBeUndefined();
  });
});

describe('trace-link helpers', () => {
  it('finds the link inside a share text and drops trailing punctuation', () => {
    expect(extractFirstUrl('Sortie de samedi : https://www.komoot.com/tour/1?share_token=x.')).toBe(
      'https://www.komoot.com/tour/1?share_token=x'
    );
    expect(extractFirstUrl('« https://connect.garmin.com/app/course/2 »')).toBe('https://connect.garmin.com/app/course/2');
    expect(extractFirstUrl('rien ici')).toBeNull();
  });

  it('guesses the source from the address alone', () => {
    expect(guessTraceLinkSource('https://connect.garmin.com/app/course/2')).toBe('garmin');
    expect(guessTraceLinkSource('https://www.komoot.fr/tour/1')).toBe('komoot');
    expect(guessTraceLinkSource('https://www.strava.com/activities/3')).toBe('strava');
    expect(guessTraceLinkSource('https://example.org/a.GPX')).toBe('gpx');
    expect(guessTraceLinkSource('https://example.org/a')).toBeNull();
  });

  it('lists the filled fields in form order, in French', () => {
    const labels = prefilledFieldLabels({
      source: 'garmin',
      url: 'https://connect.garmin.com/app/course/2',
      name: 'Boucle',
      distanceKm: 80,
      start: 'Blanmont',
      polyline: 'abc',
    });
    expect(labels).toEqual(['nom', 'distance', 'départ', 'tracé']);
    expect(joinFrench(labels)).toBe('nom, distance, départ et tracé');
    expect(joinFrench(['nom'])).toBe('nom');
  });

  it('gives the Brussels calendar day', () => {
    // 23:30 UTC on 30 November is already 1 December in Brussels.
    expect(todayInBrussels(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12-01');
  });
});
