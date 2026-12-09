import { describe, it, expect, vi, afterEach } from 'vitest';
import { probeTraceLink, resolveShortTraceLink } from '@/app/lib/trace-link-probe';

function garminEmbed(course: Record<string, unknown>): string {
  const flight = `6:["$","$L13",null,{"course":${JSON.stringify(course)},"locale":"fr-FR"}]\n`;
  return `<!DOCTYPE html><html><body><script>self.__next_f.push([1,${JSON.stringify(flight)}])</script></body></html>`;
}

function komootPage(tour: Record<string, unknown>): string {
  const props = { page: { _embedded: { tour } } };
  return `<!DOCTYPE html><html><body><script>kmtBoot.setProps(${JSON.stringify(JSON.stringify(props))});</script></body></html>`;
}

const VALID_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Test">
  <trk><name>Boucle Brabant</name>
    <trkseg>
      <trkpt lat="50.6232" lon="4.6424"><ele>100</ele></trkpt>
      <trkpt lat="50.6500" lon="4.6800"><ele>185</ele></trkpt>
    </trkseg>
  </trk>
</gpx>`;

describe('trace-link-probe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('verifies a public Garmin Connect course and returns km/D+', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          garminEmbed({
            courseName: 'NordEst_Tirlemont',
            distanceMeter: 104690,
            elevationGainMeter: 523.4,
            geoPoints: [
              { latitude: 50.6232, longitude: 4.6424, elevation: 120 },
              { latitude: 50.7, longitude: 4.8, elevation: 140 },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const res = await probeTraceLink('https://connect.garmin.com/app/course/532374522');
    expect(res).toMatchObject({
      severity: 'ok',
      code: 'verified-garmin',
      route: {
        name: 'NordEst Tirlemont',
        distanceKm: 104.7,
        elevationM: 523,
      },
    });
  });

  it('warns when a Garmin Connect course is private or unreadable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Forbidden', { status: 403 })));

    const res = await probeTraceLink('https://connect.garmin.com/modern/course/532374522');
    expect(res.severity).toBe('warning');
    expect(res.code).toBe('garmin-unreadable');
  });

  it('verifies a shared Komoot tour and warns when private', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          komootPage({
            name: 'Tour du Brabant',
            distance: 84500,
            elevation_up: 710,
            _embedded: {
              coordinates: {
                items: [
                  { lat: 50.6, lng: 4.6, alt: 100 },
                  { lat: 50.7, lng: 4.7, alt: 150 },
                ],
              },
            },
          }),
          { status: 200 }
        )
      )
    );

    const okRes = await probeTraceLink('https://www.komoot.com/tour/9?share_token=tok');
    expect(okRes).toMatchObject({
      severity: 'ok',
      code: 'verified-komoot',
      route: { name: 'Tour du Brabant', distanceKm: 84.5, elevationM: 710 },
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>login required</html>', { status: 200 })));
    const privateRes = await probeTraceLink('https://www.komoot.com/tour/9');
    expect(privateRes.severity).toBe('warning');
    expect(privateRes.code).toBe('komoot-unreadable');
  });

  it('resolves strava.app.link redirects to /activities/ as blocked error and /routes/ as warning', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://www.strava.com/activities/123456789' },
        })
      )
    );

    const actRes = await probeTraceLink('https://strava.app.link/xyz123', { context: 'event' });
    expect(actRes).toMatchObject({
      severity: 'error',
      code: 'strava-activity',
      resolvedUrl: 'https://www.strava.com/activities/123456789',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          '<html><head><meta property="og:url" content="https://www.strava.com/routes/998877" /></head></html>',
          { status: 200 }
        )
      )
    );

    const routeRes = await probeTraceLink('https://strava.app.link/routeShort');
    expect(routeRes).toMatchObject({
      severity: 'warning',
      code: 'strava-route',
      resolvedUrl: 'https://www.strava.com/routes/998877',
    });
  });

  it('warns cleanly when strava.app.link times out or rejects non-strava.app.link hosts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    const res = await probeTraceLink('https://strava.app.link/timedout');
    expect(res).toMatchObject({
      severity: 'warning',
      code: 'short-link-unresolved',
    });
    expect(await resolveShortTraceLink('https://evil.example/redirect')).toBeNull();
  });

  it('verifies direct GPX files, warns on 404 or HTML pages, and blocks private hosts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(VALID_GPX, { status: 200 })));
    const okGpx = await probeTraceLink('https://example.org/files/brabant.gpx');
    expect(okGpx).toMatchObject({
      severity: 'ok',
      code: 'verified-gpx',
      route: { name: 'Boucle Brabant', elevationM: 85 },
    });
    expect(okGpx.route?.distanceKm).toBeGreaterThan(3);

    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not found', { status: 404 })));
    expect(await probeTraceLink('https://example.org/missing.gpx')).toMatchObject({
      severity: 'warning',
      code: 'gpx-unreachable',
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html><body>Not GPX</body></html>', { status: 200 })));
    expect(await probeTraceLink('https://example.org/page.html')).toMatchObject({
      severity: 'warning',
      code: 'gpx-unreachable',
    });

    const ssrfRes = await probeTraceLink('https://127.0.0.1/secret.gpx');
    expect(ssrfRes).toMatchObject({
      severity: 'error',
      code: 'invalid-url',
    });
  });
});
