import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/traces/validate-link/route';
import * as sessionModule from '@/app/lib/auth/session';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as probeModule from '@/app/lib/trace-link-probe';

function makeReq(body: unknown) {
  return new NextRequest('http://localhost:3000/api/traces/validate-link', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/traces/validate-link', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue(null);

    const res = await POST(makeReq({ url: 'https://connect.garmin.com/app/course/1' }));
    expect(res.status).toBe(401);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('returns 403 for a member without events or traces section access', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'm1',
      isAdmin: false,
      role: ['Member'],
    } as never);
    vi.spyOn(adminAccessModule, 'allowedAdminSections').mockResolvedValue(['blog']);

    const res = await POST(makeReq({ url: 'https://connect.garmin.com/app/course/1' }));
    expect(res.status).toBe(403);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('allows an events officer (Capitaine de Route) and a traces officer', async () => {
    vi.spyOn(probeModule, 'probeTraceLink').mockResolvedValue({
      severity: 'ok',
      code: 'verified-garmin',
      message: 'Parcours Garmin Connect vérifié · GPX disponible',
      route: { distanceKm: 85.2, elevationM: 640 },
    });

    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'cap-1',
      isAdmin: false,
      role: ['Capitaine de Route'],
    } as never);
    vi.spyOn(adminAccessModule, 'allowedAdminSections').mockResolvedValue(['events']);

    const resEvents = await POST(
      makeReq({ url: 'https://connect.garmin.com/app/course/532374522', context: 'event' })
    );
    expect(resEvents.status).toBe(200);
    expect(resEvents.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await resEvents.json()).toMatchObject({
      severity: 'ok',
      code: 'verified-garmin',
      route: { distanceKm: 85.2, elevationM: 640 },
    });

    vi.spyOn(adminAccessModule, 'allowedAdminSections').mockResolvedValue(['traces']);
    const resTraces = await POST(
      makeReq({ url: 'https://connect.garmin.com/app/course/532374522', context: 'map', hasTrackData: true })
    );
    expect(resTraces.status).toBe(200);
    expect(probeModule.probeTraceLink).toHaveBeenLastCalledWith(
      'https://connect.garmin.com/app/course/532374522',
      { context: 'map', hasTrackData: true }
    );
  });

  it('returns 400 on invalid JSON or missing url, and 200 for full admins', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'admin-1',
      isAdmin: true,
      role: ['Admin'],
    } as never);
    vi.spyOn(probeModule, 'probeTraceLink').mockResolvedValue({
      severity: 'error',
      code: 'strava-activity',
      message: 'Lien d’activité Strava',
    });

    expect((await POST(makeReq('{bad json'))).status).toBe(400);
    expect((await POST(makeReq({ url: '   ' }))).status).toBe(400);

    const res = await POST(makeReq({ url: 'https://www.strava.com/activities/42' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      severity: 'error',
      code: 'strava-activity',
    });
  });
});
