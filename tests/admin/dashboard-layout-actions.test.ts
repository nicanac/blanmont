import { describe, it, expect, vi, beforeEach } from 'vitest';
import { defaultDashboardLayout } from '@/app/admin/lib/dashboard-layout';

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  save: vi.fn(),
  clear: vi.fn(),
}));

vi.mock('@/app/lib/auth/session', () => ({ requireAdminSession: mocks.requireAdminSession }));
vi.mock('@/app/lib/firebase/admin-dashboard-layout', () => ({
  saveAdminDashboardLayout: mocks.save,
  clearAdminDashboardLayout: mocks.clear,
}));

import { resetDashboardLayoutAction, saveDashboardLayoutAction } from '@/app/admin/dashboard-actions';

describe('dashboard layout actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdminSession.mockResolvedValue({ id: 'admin-1', name: 'Admin' });
    mocks.save.mockResolvedValue(true);
    mocks.clear.mockResolvedValue(true);
  });

  it('refuses a non-admin and writes nothing', async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error('Accès refusé.'));
    expect(await saveDashboardLayoutAction(defaultDashboardLayout())).toEqual({ success: false, error: 'Accès refusé.' });
    expect(await resetDashboardLayoutAction()).toEqual({ success: false, error: 'Accès refusé.' });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it('refuses a malformed layout', async () => {
    expect(await saveDashboardLayoutAction({ version: 2 })).toEqual({ success: false, error: 'Disposition invalide.' });
    expect(await saveDashboardLayoutAction('x'.repeat(10))).toMatchObject({ success: false });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('stores the normalised layout under the session member, never an id from the client', async () => {
    const sent = { ...defaultDashboardLayout(), quickActions: ['banque', 'unknown'], memberId: 'someone-else' };
    expect(await saveDashboardLayoutAction(sent)).toEqual({ success: true });
    expect(mocks.save).toHaveBeenCalledWith('admin-1', expect.objectContaining({ quickActions: ['banque'] }));
    expect(mocks.save.mock.calls[0][1]).not.toHaveProperty('memberId');
  });

  it('says when the layout could only be kept on the device', async () => {
    mocks.save.mockResolvedValue(false);
    expect(await saveDashboardLayoutAction(defaultDashboardLayout())).toEqual({
      success: false,
      error: 'Disposition gardée sur cet appareil seulement.',
    });
  });

  it('clears the stored layout on reset', async () => {
    expect(await resetDashboardLayoutAction()).toEqual({ success: true });
    expect(mocks.clear).toHaveBeenCalledWith('admin-1');
  });
});
