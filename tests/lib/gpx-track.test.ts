import { describe, it, expect } from 'vitest';
import {
  extractElevationProfile,
  extractTrackBounds,
  isAllowedGpxUrl,
  isKomootUrl,
  isWebPageUrl,
  parseGpx,
  readTextCapped,
} from '@/app/lib/gpx-track';

describe('gpx-track SSRF & URL guards', () => {
  it('allows only public HTTPS GPX URLs and blocks loopback / private / metadata ranges', () => {
    expect(isAllowedGpxUrl('https://storage.googleapis.com/bucket/route.gpx')).toBe(true);
    expect(isAllowedGpxUrl('http://storage.googleapis.com/bucket/route.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://localhost/route.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://127.0.0.1/route.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://[::1]/route.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedGpxUrl('https://10.0.0.5/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://172.16.0.1/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://192.168.1.10/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://100.64.0.1/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://[fe80::1]/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://[fd00::1]/internal.gpx')).toBe(false);
    expect(isAllowedGpxUrl('https://[::ffff:169.254.169.254]/latest')).toBe(false);
  });

  it('distinguishes Komoot tour URLs and detects HTML tour web pages', () => {
    expect(isKomootUrl('https://www.komoot.com/tour/12345')).toBe(true);
    expect(isKomootUrl('https://www.komoot.fr/tour/968833009')).toBe(true);
    expect(isKomootUrl('https://evilkomoot.com/tour/12345')).toBe(false);

    expect(isWebPageUrl('https://www.komoot.com/tour/968833009')).toBe(true);
    expect(isWebPageUrl('https://www.strava.com/routes/123')).toBe(true);
    expect(isWebPageUrl('https://tourpic-vector.maps.komoot.net/r.jpg')).toBe(false);
  });
});

describe('gpx-track parsing, elevation profile & bounds', () => {
  const sampleGpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Blanmont Loop</name>
    <trkseg>
      <trkpt lat="50.62" lon="4.64"><ele>120</ele></trkpt>
      <trkpt lat="50.63" lon="4.65"><ele>150</ele></trkpt>
      <trkpt lat="50.64" lon="4.66"><ele>135</ele></trkpt>
    </trkseg>
  </trk>
</gpx>`;

  it('extracts smoothed elevation profile and route bounds from GPX lines', () => {
    const parsed = parseGpx(sampleGpx);
    expect(parsed?.name).toBe('Blanmont Loop');
    const lines = parsed?.lines ?? [];

    const profile = extractElevationProfile(lines);
    expect(profile).toHaveLength(3);
    expect(profile[0]).toEqual([0, 120]);
    expect(profile[1][0]).toBeGreaterThan(0);
    expect(profile[2][1]).toBe(135);

    const bounds = extractTrackBounds(lines);
    expect(bounds).toEqual({
      startCoords: [50.62, 4.64],
      bounds: [
        [50.62, 4.64],
        [50.64, 4.66],
      ],
    });
  });

  it('returns empty elevation profile when elevation points are missing', () => {
    expect(extractElevationProfile([[[4.64, 50.62], [4.65, 50.63]]])).toEqual([]);
  });

  it('rejects oversized bodies via readTextCapped', async () => {
    const tooBigHeader = new Response('short', {
      headers: { 'content-length': '2048' },
    });
    expect(await readTextCapped(tooBigHeader, 1024)).toBeNull();

    const streamedBig = new Response('x'.repeat(200));
    expect(await readTextCapped(streamedBig, 100)).toBeNull();

    const okRes = new Response('<gpx/>');
    expect(await readTextCapped(okRes, 100)).toBe('<gpx/>');
  });
});
