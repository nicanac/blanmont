import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { GET, PATCH, DELETE } from '@/app/api/traces/[id]/route';
import * as firebaseRoot from '@/app/lib/firebase';
import * as sessionModule from '@/app/lib/auth/session';

describe('Trace API Endpoints (/api/traces/[id])', () => {
  const mockContext = {
    params: Promise.resolve({ id: 'trace-123' }),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /api/traces/[id]', () => {
    it('returns 200 with trace data when trace is found', async () => {
      const mockTrace = {
        id: 'trace-123',
        name: 'Tour du Brabant',
        distance: 85,
        elevation: 650,
      };

      vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue(mockTrace as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123');
      const res = await GET(req, mockContext);

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.id).toBe('trace-123');
      expect(data.name).toBe('Tour du Brabant');
    });

    it('strips gpxContent by default and returns it when includeGpx=1 is set', async () => {
      const mockTrace = {
        id: 'trace-gpx',
        name: 'Route GPX',
        distance: 80,
        gpxContent: '<gpx>xml</gpx>',
      };
      vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue(mockTrace as any);

      const defaultRes = await GET(new NextRequest('http://localhost:3000/api/traces/trace-gpx'), {
        params: Promise.resolve({ id: 'trace-gpx' }),
      });
      expect((await defaultRes.json()).gpxContent).toBeUndefined();

      const fullRes = await GET(
        new NextRequest('http://localhost:3000/api/traces/trace-gpx?includeGpx=1'),
        { params: Promise.resolve({ id: 'trace-gpx' }) }
      );
      expect((await fullRes.json()).gpxContent).toBe('<gpx>xml</gpx>');
    });

    it('returns 404 when trace is not found', async () => {
      vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue(null);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-missing');
      const res = await GET(req, { params: Promise.resolve({ id: 'trace-missing' }) });

      expect(res.status).toBe(404);
      const data = await res.json();
      expect(data.error).toBe('Trace not found');
    });

    it('returns 500 when database error occurs', async () => {
      vi.spyOn(firebaseRoot, 'getTrace').mockRejectedValue(new Error('Firebase DB timeout'));

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123');
      const res = await GET(req, mockContext);

      expect(res.status).toBe(500);
      const data = await res.json();
      expect(data.error).toBe('Failed to fetch trace');
    });
  });

  describe('PATCH /api/traces/[id]', () => {
    it('requires admin authorization', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: false,
        response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      } as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Updated Name' }),
      });

      const res = await PATCH(req, mockContext);
      expect(res.status).toBe(401);
    });

    it('updates trace properties when admin is authorized', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      vi.spyOn(firebaseRoot, 'updateTrace').mockResolvedValue({ success: true } as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123', {
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Collines de Villers',
          distance: 92,
          elevation: 740,
        }),
      });

      const res = await PATCH(req, mockContext);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(firebaseRoot.updateTrace).toHaveBeenCalledWith(
        'trace-123',
        expect.objectContaining({
          name: 'Collines de Villers',
          distance: 92,
        })
      );
    });

    it('rejects invalid PATCH payloads via Zod validation', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123', {
        method: 'PATCH',
        body: JSON.stringify({
          distance: -10,
          mapUrl: 'javascript:alert(1)',
        }),
      });

      const res = await PATCH(req, mockContext);
      expect(res.status).toBe(400);
    });

    it('rejects Garmin/Strava activity links without track data and allows Strava activity mapUrl when track data exists', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
        id: 'trace-123',
        name: 'Sans tracé',
      } as any);
      const updateSpy = vi.spyOn(firebaseRoot, 'updateTrace').mockResolvedValue({ success: true } as any);

      const garminAct = await PATCH(
        new NextRequest('http://localhost:3000/api/traces/trace-123', {
          method: 'PATCH',
          body: JSON.stringify({ mapUrl: 'https://connect.garmin.com/modern/activity/12345' }),
        }),
        mockContext
      );
      expect(garminAct.status).toBe(400);

      const stravaNoTrack = await PATCH(
        new NextRequest('http://localhost:3000/api/traces/trace-123', {
          method: 'PATCH',
          body: JSON.stringify({ mapUrl: 'https://www.strava.com/activities/999' }),
        }),
        mockContext
      );
      expect(stravaNoTrack.status).toBe(400);
      expect(updateSpy).not.toHaveBeenCalled();

      // When track data is stored on the trace, keeping a Strava activity mapUrl is allowed.
      vi.spyOn(firebaseRoot, 'getTrace').mockResolvedValue({
        id: 'trace-123',
        name: 'Avec tracé',
        polyline: '_p~iF~ps|U_ulLnnqC',
      } as any);
      const stravaWithTrack = await PATCH(
        new NextRequest('http://localhost:3000/api/traces/trace-123', {
          method: 'PATCH',
          body: JSON.stringify({ mapUrl: 'https://www.strava.com/activities/999' }),
        }),
        mockContext
      );
      expect(stravaWithTrack.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('DELETE /api/traces/[id]', () => {
    it('requires admin authorization', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: false,
        response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      } as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123', {
        method: 'DELETE',
      });

      const res = await DELETE(req, mockContext);
      expect(res.status).toBe(403);
    });

    it('deletes trace when admin is authorized', async () => {
      vi.spyOn(sessionModule, 'verifyAdminRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      vi.spyOn(firebaseRoot, 'deleteTrace').mockResolvedValue({ success: true } as any);

      const req = new NextRequest('http://localhost:3000/api/traces/trace-123', {
        method: 'DELETE',
      });

      const res = await DELETE(req, mockContext);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(firebaseRoot.deleteTrace).toHaveBeenCalledWith('trace-123');
    });
  });
});
