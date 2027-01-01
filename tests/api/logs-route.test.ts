import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { POST, GET, PATCH, DELETE } from '@/app/api/logs/route';
import * as sessionModule from '@/app/lib/auth/session';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as activityLoggerModule from '@/app/lib/logging/activityLogger';

describe('Logs API Route (/api/logs)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('POST /api/logs (Ingestion)', () => {
    it('accepts valid client activity payload and returns 201', async () => {
      vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue(null);
      vi.spyOn(activityLoggerModule, 'recordActivity').mockResolvedValue('log_12345_abc');

      const body = {
        category: 'navigation',
        action: 'traces:gpx_download',
        title: 'Téléchargement GPX : Namur',
        path: '/traces/namur',
        visitorId: 'anon_test_123',
      };

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '194.154.20.99',
        },
        body: JSON.stringify(body),
      });

      const res = await POST(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.id).toBe('log_12345_abc');
    });

    it('writes an error that repeats once, and still answers 201', async () => {
      vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue(null);
      const record = vi.spyOn(activityLoggerModule, 'recordActivity').mockResolvedValue('log_1');
      const send = (): Promise<Response> =>
        POST(
          new NextRequest('http://localhost:3000/api/logs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '194.154.20.99' },
            body: JSON.stringify({ category: 'technical', action: 'error:page', title: 'Page d’erreur affichée : /a', severity: 'error', path: '/a' }),
          })
        );
      expect((await send()).status).toBe(201);
      expect((await send()).status).toBe(201);
      expect(record).toHaveBeenCalledTimes(1);
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ category: 'technical', severity: 'error' }));
    });

    it('rejects invalid payload with 400', async () => {
      const invalidBody = {
        category: 'invalid_category',
        action: '',
      };

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidBody),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe('Validation failed');
    });
  });

  describe('GET /api/logs (Admin Query)', () => {
    it('returns 401/403 if user is not admin', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: false,
        response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      } as any);

      const req = new NextRequest('http://localhost:3000/api/logs');
      const res = await GET(req);
      expect(res.status).toBe(401);
    });

    it('returns logs list for admin request', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const mockLogs = [
        {
          id: 'log-1',
          timestamp: '2026-10-08T10:00:00Z',
          category: 'auth',
          action: 'auth:login_success',
          title: 'Connexion',
          severity: 'info',
        },
      ];
      vi.spyOn(activityLoggerModule, 'getActivityLogs').mockResolvedValue(mockLogs as any);

      const req = new NextRequest('http://localhost:3000/api/logs?limit=50&reviewStatus=unreviewed');
      const res = await GET(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.logs.length).toBe(1);
      expect(json.count).toBe(1);
    });

    describe('figures computed over a whole period', () => {
      const log = (id: string, category: string) => ({
        id,
        timestamp: new Date().toISOString(),
        timestampMs: Date.now(),
        category,
        action: 'x',
        title: 'x',
        severity: 'info',
        user: { isAuthenticated: false, visitorId: id },
        context: { path: '/' },
      });
      beforeEach(() => {
        vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
          authorized: true,
          user: { id: 'admin-1', isAdmin: true },
        } as any);
      });
      const get = (query: string) => GET(new NextRequest(`http://localhost:3000/api/logs?${query}`));

      it('returns the audit report of a period, past the 500 rows of a list', async () => {
        const logs = [...Array.from({ length: 700 }, (_, i) => log(`v${i}`, 'navigation')), log('s', 'security')];
        const since = vi.spyOn(activityLoggerModule, 'getActivityLogsSince').mockResolvedValue(logs as any);
        const { report } = await (await get('report=30d')).json();
        expect(report).toMatchObject({ totalLogs: 701, uniqueVisitors: 701, securityAlerts: 1 });
        const [from, to] = since.mock.calls[0];
        expect((to as number) - from).toBe(30 * 86_400_000);
      });

      it('returns the figures of the charts', async () => {
        vi.spyOn(activityLoggerModule, 'getActivityLogsSince').mockResolvedValue([log('v', 'navigation')] as any);
        const { analytics } = await (await get('analytics=true')).json();
        expect(analytics.total).toBe(1);
        expect(analytics.daily).toHaveLength(14);
      });

      it('refuses an unknown period, and fails when the journal cannot be read', async () => {
        const since = vi.spyOn(activityLoggerModule, 'getActivityLogsSince').mockRejectedValue(new Error('down'));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect((await get('report=1y')).status).toBe(400);
        expect(since).not.toHaveBeenCalled();
        expect((await get('report=7d')).status).toBe(500);
      });
    });

    it('returns aggregated stats when stats=true is requested', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const mockStats = {
        total: 42,
        byCategory: { auth: 10, navigation: 20, participation: 5, admin: 5, security: 2 },
        bySeverity: { info: 38, warn: 2, error: 1, security: 1 },
        byReviewStatus: { unreviewed: 30, reviewed: 10, flagged: 2 },
        uniqueVisitors: 15,
        activeMembers: 8,
        adminActionsCount: 5,
        securityAlertsCount: 2,
      };
      vi.spyOn(activityLoggerModule, 'getActivityStats').mockResolvedValue(mockStats as any);

      const req = new NextRequest('http://localhost:3000/api/logs?stats=true');
      const res = await GET(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.stats.total).toBe(42);
    });
  });

  describe('PATCH /api/logs (Review Moderation)', () => {
    it('returns 401 if user is not admin', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: false,
        response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      } as any);

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'PATCH',
        body: JSON.stringify({ logId: 'log_1', status: 'reviewed' }),
      });
      const res = await PATCH(req);
      expect(res.status).toBe(401);
    });

    it('updates a single log review status and note', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', name: 'Admin Nicolas', isAdmin: true },
      } as any);

      vi.spyOn(activityLoggerModule, 'updateLogReview').mockResolvedValue(true);

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logId: 'log_123',
          status: 'flagged',
          notes: 'Analyse en cours',
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.review.status).toBe('flagged');
      expect(json.review.notes).toBe('Analyse en cours');
      expect(json.review.reviewedBy).toBe('Admin Nicolas');
    });

    it('updates batch reviews when logIds array is provided', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', name: 'Admin Nicolas', isAdmin: true },
      } as any);

      vi.spyOn(activityLoggerModule, 'batchUpdateLogReviews').mockResolvedValue({ updatedCount: 3 });

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logIds: ['log_1', 'log_2', 'log_3'],
          status: 'reviewed',
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.updatedCount).toBe(3);
    });

    it('returns 400 on invalid payload', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/logs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logId: '',
          status: 'invalid_status',
        }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /api/logs (Prune)', () => {
    it('prunes logs older than days parameter', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      vi.spyOn(activityLoggerModule, 'pruneActivityLogs').mockResolvedValue({ deletedCount: 17 });

      const req = new NextRequest('http://localhost:3000/api/logs?days=90', { method: 'DELETE' });
      const res = await DELETE(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.deletedCount).toBe(17);
    });
  });
});

