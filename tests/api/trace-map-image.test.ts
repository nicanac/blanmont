import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import * as firebaseModule from '@/app/lib/firebase';
import * as mapImageModule from '@/app/lib/trace-map-image';
import { GET } from '@/app/api/traces/[id]/map-image/route';

describe('GET /api/traces/[id]/map-image', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const makeReq = (id: string) =>
    new NextRequest(`http://localhost:3000/api/traces/${id}/map-image`);

  it('returns 200 image/webp with cache headers when trace has polyline and tiles load', async () => {
    vi.spyOn(firebaseModule, 'getTrace').mockResolvedValue({
      id: 'trace_1',
      name: 'Boucle',
      distance: 80,
      elevation: 400,
      surface: 'Road',
      quality: 3,
      description: '',
      polyline: '_p~iF~ps|U_ulLnnqC',
    });
    vi.spyOn(mapImageModule, 'renderTraceMapImage').mockResolvedValue({
      buffer: Buffer.from('RIFFmockwebp'),
      tilesLoaded: 4,
      tilesTotal: 4,
      contentType: 'image/webp',
    });

    const res = await GET(makeReq('trace_1'), { params: Promise.resolve({ id: 'trace_1' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/webp');
    expect(res.headers.get('Cache-Control')).toContain('public');
  });

  it('returns 404 when the trace is missing or has no polyline', async () => {
    vi.spyOn(firebaseModule, 'getTrace').mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'trace_empty',
      name: 'Sans tracé',
      distance: 50,
      elevation: 200,
      surface: 'Road',
      quality: 3,
      description: '',
      polyline: '',
    });

    const r1 = await GET(makeReq('missing'), { params: Promise.resolve({ id: 'missing' }) });
    expect(r1.status).toBe(404);

    const r2 = await GET(makeReq('trace_empty'), {
      params: Promise.resolve({ id: 'trace_empty' }),
    });
    expect(r2.status).toBe(404);
  });

  it('returns 503 with Cache-Control: no-store when all tile providers fail', async () => {
    vi.spyOn(firebaseModule, 'getTrace').mockResolvedValue({
      id: 'trace_2',
      name: 'Boucle',
      distance: 80,
      elevation: 400,
      surface: 'Road',
      quality: 3,
      description: '',
      polyline: '_p~iF~ps|U_ulLnnqC',
    });
    vi.spyOn(mapImageModule, 'renderTraceMapImage').mockResolvedValue({
      buffer: Buffer.from('RIFFblank'),
      tilesLoaded: 0,
      tilesTotal: 4,
      contentType: 'image/webp',
    });

    const res = await GET(makeReq('trace_2'), { params: Promise.resolve({ id: 'trace_2' }) });
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
