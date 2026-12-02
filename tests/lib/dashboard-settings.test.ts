import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_ADMIN_DASHBOARD_SETTINGS,
  normalizeAdminDashboardSettings,
} from '@/app/lib/admin/dashboard-settings';
import { GET, PUT } from '@/app/api/admin/dashboard-settings/route';
import { resetMockAdminDashboardSettings } from '@/app/lib/firebase/dashboard-settings';
import { USERS, requestAs } from './rbac-fixtures';

const revalidatePathMock = vi.hoisted(() => vi.fn());
vi.mock('next/cache', () => ({
  revalidatePath: revalidatePathMock,
}));

const OWNER = 'owner@example.test';

describe('admin dashboard settings contract & API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    revalidatePathMock.mockReset();
    resetMockAdminDashboardSettings();
    vi.stubEnv('OWNER_EMAILS', OWNER);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('normalizes untrusted input safely and fails closed to v1', () => {
    expect(normalizeAdminDashboardSettings(null)).toEqual(DEFAULT_ADMIN_DASHBOARD_SETTINGS);
    expect(normalizeAdminDashboardSettings(undefined)).toEqual(DEFAULT_ADMIN_DASHBOARD_SETTINGS);
    expect(normalizeAdminDashboardSettings({ version: 'v3', updatedAt: 123 })).toEqual({
      version: 'v1',
      updatedAt: '',
    });
    expect(
      normalizeAdminDashboardSettings({
        version: 'v2',
        updatedAt: '2026-12-01T10:00:00.000Z',
        updatedBy: 'owner-1',
      })
    ).toEqual({
      version: 'v2',
      updatedAt: '2026-12-01T10:00:00.000Z',
      updatedBy: 'owner-1',
    });
  });

  it('allows only the site owner on GET /api/admin/dashboard-settings', async () => {
    const unauth = await GET(await requestAs('/api/admin/dashboard-settings'));
    expect(unauth.status).toBe(401);

    const admin = await GET(await requestAs('/api/admin/dashboard-settings', USERS.admin));
    expect(admin.status).toBe(403);

    const owner = await GET(await requestAs('/api/admin/dashboard-settings', USERS.owner));
    expect(owner.status).toBe(200);
    expect(await owner.json()).toEqual({
      settings: { version: 'v1', updatedAt: '' },
    });
  });

  it('validates payloads and persists updates on PUT /api/admin/dashboard-settings', async () => {
    const adminPut = await PUT(
      await requestAs('/api/admin/dashboard-settings', USERS.admin, {
        method: 'PUT',
        body: { version: 'v2' },
      })
    );
    expect(adminPut.status).toBe(403);

    const invalidPut = await PUT(
      await requestAs('/api/admin/dashboard-settings', USERS.owner, {
        method: 'PUT',
        body: { version: 'v99' },
      })
    );
    expect(invalidPut.status).toBe(400);

    const okPut = await PUT(
      await requestAs('/api/admin/dashboard-settings', USERS.owner, {
        method: 'PUT',
        body: { version: 'v2' },
      })
    );
    expect(okPut.status).toBe(200);
    const body = await okPut.json();
    expect(body.success).toBe(true);
    expect(body.settings.version).toBe('v2');
    expect(body.settings.updatedBy).toBe('owner-1');
    expect(revalidatePathMock).toHaveBeenCalledWith('/admin');
    expect(revalidatePathMock).toHaveBeenCalledWith('/admin/v2');

    const afterGet = await GET(await requestAs('/api/admin/dashboard-settings', USERS.owner));
    expect((await afterGet.json()).settings.version).toBe('v2');
  });
});
