import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import polylineCodec from '@mapbox/polyline';
import * as adminAccess from '@/app/lib/auth/admin-access';
import * as stops from '@/app/features/planner/lib/stops';
import { POST } from '@/app/api/admin/planner/stops/route';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

const ask = (body: unknown): NextRequest =>
  new NextRequest('http://localhost/api/admin/planner/stops', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const polyline = polylineCodec.encode([[50.62, 4.64], [50.64, 4.66]]);

describe('POST /api/admin/planner/stops', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAccess, 'verifySectionRequest').mockResolvedValue({ authorized: true, user: { id: 'admin' } } as never);
  });

  it('is closed to anyone without the traces section', async () => {
    vi.spyOn(adminAccess, 'verifySectionRequest').mockResolvedValue({ authorized: false, response: NextResponse.json({}, { status: 403 }) });
    const search = vi.spyOn(stops, 'fetchStops');
    expect((await POST(ask({ polyline }))).status).toBe(403);
    expect(search).not.toHaveBeenCalled();
  });

  it('refuses a body that is not a line', async () => {
    for (const body of ['nope', {}, { polyline: 42 }, { polyline: polylineCodec.encode([[50.62, 4.64]]) }]) expect((await POST(ask(body))).status).toBe(400);
  });

  it('answers the stops, or says that OpenStreetMap is down', async () => {
    const search = vi.spyOn(stops, 'fetchStops').mockResolvedValueOnce([]);
    expect(await (await POST(ask({ polyline }))).json()).toEqual({ stops: [] });
    expect(search.mock.calls[0][0]).toEqual([[50.62, 4.64], [50.64, 4.66]]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    search.mockRejectedValueOnce(new Error('down'));
    const res = await POST(ask({ polyline }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/OpenStreetMap/);
  });
});
