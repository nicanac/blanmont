import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/traces/[id]/gpx/route';
import * as firebaseRoot from '@/app/lib/firebase';
import * as traceRoute from '@/app/lib/trace-route';

describe('GET /api/traces/[id]/gpx', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 404 when the trace does not exist', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue(null);
    const res = await GET(new NextRequest('http://localhost/api/traces/missing/gpx'), {
      params: Promise.resolve({ id: 'missing' }),
    });
    expect(res.status).toBe(404);
  });

  it('serves stored gpxContent immediately with attachment headers', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
      id: 't1',
      name: 'Côte de Villers',
      distance: 75,
      surface: 'Road',
      quality: 4,
      description: '',
      gpxContent: '<gpx><trk><name>Raw</name></trk></gpx>',
    });

    const res = await GET(new NextRequest('http://localhost/api/traces/t1/gpx'), {
      params: Promise.resolve({ id: 't1' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/gpx+xml');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="cote-de-villers.gpx"');
    expect(await res.text()).toContain('<name>Raw</name>');
  });

  it('fetches from allowed gpxStorageUrl / gpxUrl and falls back to Garmin course export', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
      id: 't2',
      name: 'Garmin Tour',
      distance: 90,
      surface: 'Road',
      quality: 4,
      description: '',
      gpxUrl: 'https://connect.garmin.com/modern/course/987654',
    });
    vi.spyOn(traceRoute, 'garminCourseId').mockReturnValue('987654');
    vi.spyOn(traceRoute, 'fetchGarminCourseGpx').mockResolvedValue({
      gpx: '<gpx><trk><name>Garmin</name></trk></gpx>',
    } as any);

    const res = await GET(new NextRequest('http://localhost/api/traces/t2/gpx'), {
      params: Promise.resolve({ id: 't2' }),
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<name>Garmin</name>');
  });

  it('blocks SSRF internal gpxUrl and falls back to polyline + interpolated elevationProfile', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
      id: 't3',
      name: 'Polyline Fallback',
      distance: 10,
      surface: 'Road',
      quality: 4,
      description: '',
      gpxUrl: 'https://127.0.0.1/internal.gpx',
      polyline: '_p~iF~ps|U_ulLnnqC',
      elevationProfile: [
        [0, 120],
        [50, 220],
      ],
    });
    vi.spyOn(traceRoute, 'garminCourseId').mockReturnValue(null);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    const res = await GET(new NextRequest('http://localhost/api/traces/t3/gpx'), {
      params: Promise.resolve({ id: 't3' }),
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<ele>120</ele>');
  });

  it('fetches from Komoot mapUrl when GPX files are absent before falling back to polyline', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
      id: 't-komoot',
      name: 'Komoot Loop',
      distance: 100,
      surface: 'Road',
      quality: 5,
      description: '',
      mapUrl: 'https://www.komoot.fr/tour/761370805?share_token=abc',
    });
    vi.spyOn(traceRoute, 'garminCourseId').mockReturnValue(null);
    vi.spyOn(traceRoute, 'komootTourId').mockReturnValue('761370805');
    vi.spyOn(traceRoute, 'fetchKomootTourGpx').mockResolvedValue({
      name: 'Komoot Loop',
      gpx: '<gpx><trk><name>Komoot Loop</name></trk></gpx>',
    });

    const res = await GET(new NextRequest('http://localhost/api/traces/t-komoot/gpx'), {
      params: Promise.resolve({ id: 't-komoot' }),
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<name>Komoot Loop</name>');
  });

  it('serves the line edited in the planner, not the file it came from, with its stops', async () => {
    const trace = {
      id: 't5',
      name: 'Retouché',
      distance: 10,
      surface: 'Road',
      quality: 3,
      description: '',
      gpxContent: '<gpx><trk><name>Ancien tracé</name></trk></gpx>',
      polyline: '_p~iF~ps|U_ulLnnqC',
      keyPoints: [{ id: 'a', kind: 'cafe' as const, name: 'Chez Léa', lat: 50.6, lon: 4.6 }],
    };
    const download = async (): Promise<string> =>
      (await GET(new NextRequest('http://localhost/api/traces/t5/gpx'), { params: Promise.resolve({ id: 't5' }) })).text();

    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({ ...trace, lineEditedAt: '2026-12-22T10:00:00.000Z' });
    const edited = await download();
    expect(edited).not.toContain('Ancien tracé');
    expect(edited).toContain('<trkpt lat="38.5"');
    expect(edited).toContain('<name>Chez Léa</name>');

    // Stops alone leave the original file in place.
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue(trace);
    const original = await download();
    expect(original).toContain('Ancien tracé');
    expect(original).toContain('<name>Chez Léa</name>');
  });

  it('returns 404 when trace has neither GPX nor polyline', async () => {
    vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
      id: 't4',
      name: 'No Geometry',
      distance: 50,
      surface: 'Road',
      quality: 3,
      description: '',
    });

    const res = await GET(new NextRequest('http://localhost/api/traces/t4/gpx'), {
      params: Promise.resolve({ id: 't4' }),
    });
    expect(res.status).toBe(404);
  });
});
