import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const verifySectionRequest = vi.fn();

vi.mock('@/app/lib/auth/admin-access', () => ({
  verifySectionRequest: (...args: unknown[]) => verifySectionRequest(...args),
}));

import { POST } from '@/app/api/admin/parse-gpx/route';

describe('POST /api/admin/parse-gpx', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    verifySectionRequest.mockReset();
  });

  it('requires traces section authorization', async () => {
    verifySectionRequest.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const res = await POST(
      new NextRequest('http://localhost/api/admin/parse-gpx', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://example.org/route.gpx' }),
      })
    );
    expect(res.status).toBe(401);
  });

  it('blocks private SSRF URLs and HTML tour pages before fetching', async () => {
    verifySectionRequest.mockResolvedValue({ authorized: true });
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    const ssrfRes = await POST(
      new NextRequest('http://localhost/api/admin/parse-gpx', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://192.168.1.10/secret.gpx' }),
      })
    );
    expect(ssrfRes.status).toBe(400);

    const htmlRes = await POST(
      new NextRequest('http://localhost/api/admin/parse-gpx', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://www.komoot.com/tour/123456' }),
      })
    );
    expect(htmlRes.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('parses a valid public HTTPS GPX XML into stats, polyline, profile and bounds', async () => {
    verifySectionRequest.mockResolvedValue({ authorized: true });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Test Track</name><trkseg>
    <trkpt lat="50.6200" lon="4.6400"><ele>120</ele></trkpt>
    <trkpt lat="50.6300" lon="4.6500"><ele>155</ele></trkpt>
  </trkseg></trk>
</gpx>`;

    global.fetch = vi.fn().mockResolvedValue(new Response(xml, { status: 200 }));

    const res = await POST(
      new NextRequest('http://localhost/api/admin/parse-gpx', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://storage.googleapis.com/club/test.gpx' }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Number(data.distance)).toBeGreaterThan(1);
    expect(data.elevation).toBe(35);
    expect(data.polyline).toBeTruthy();
    expect(data.elevationProfile).toHaveLength(2);
    expect(data.startCoords).toEqual([50.62, 4.64]);
    expect(data.bounds).toEqual([
      [50.62, 4.64],
      [50.63, 4.65],
    ]);
  });
});
