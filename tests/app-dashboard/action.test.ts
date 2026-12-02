import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateAppDashboardAction } from '@/app/actions';
import * as sessionModule from '@/app/lib/auth/session';
import * as adminModule from '@/app/lib/firebase/admin';
import { revalidatePath } from 'next/cache';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: vi.fn((fn) => fn),
}));

/** Saving the phone-app dashboard (docs/pwa.md « Mon tableau »). */

function mockDatabase() {
  const update = vi.fn().mockResolvedValue(undefined);
  const ref = vi.fn().mockReturnValue({ update });
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as never);
  return { ref, update };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('updateAppDashboardAction', () => {
  it('saves the blocks, in order, on the signed-in member only', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({ id: 'member_42', name: 'Julie' } as never);
    const { ref, update } = mockDatabase();
    await expect(updateAppDashboardAction({ widgets: ['carre-vert', 'sondage', 'pass'] })).resolves.toEqual({
      success: true,
    });
    expect(ref).toHaveBeenCalledWith('members/member_42');
    const written = update.mock.calls[0][0];
    expect(written.appDashboard).toEqual(['carre-vert', 'sondage', 'pass']);
    expect(Object.keys(written).sort()).toEqual(['appDashboard', 'updatedAt']);
    expect(revalidatePath).toHaveBeenCalledWith('/mon-tableau');
  });

  it('refuses a visitor without writing anything', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    const { update } = mockDatabase();
    await expect(updateAppDashboardAction({ widgets: ['sondage'] })).resolves.toEqual({
      success: false,
      error: 'Vous devez être connecté.',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    [{ widgets: [] }, 'Gardez au moins un bloc sur votre tableau.'],
    [{ widgets: ['sondage', 'role'] }, undefined],
    [{ widgets: ['sondage'], role: ['Admin'] }, null],
  ])('refuses %j and never writes another field', async (input, message) => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({ id: 'member_42', name: 'Julie' } as never);
    const { update } = mockDatabase();
    const result = await updateAppDashboardAction(input);
    if (message === null) {
      // Extra keys are stripped by the schema: only appDashboard is written.
      expect(result).toEqual({ success: true });
      expect(Object.keys(update.mock.calls[0][0]).sort()).toEqual(['appDashboard', 'updatedAt']);
      return;
    }
    expect(result.success).toBe(false);
    if (message && !result.success) expect(result.error).toBe(message);
    expect(update).not.toHaveBeenCalled();
  });
});
