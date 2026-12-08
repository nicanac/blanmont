import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { revalidatePath } = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath,
}));

import { GET, PUT } from '@/app/api/admin/saturday-ride-settings/route';
import * as settingsModule from '@/app/lib/firebase/saturday-ride-settings';
import * as sessionModule from '@/app/lib/auth/session';

const URL = 'http://localhost:3000/api/admin/saturday-ride-settings';

const asOwner = (): void => {
  vi.spyOn(sessionModule, 'verifyOwnerRequest').mockResolvedValue({
    authorized: true,
    user: { id: 'owner-1', isAdmin: true },
  } as never);
};

const putRequest = (body: unknown): NextRequest =>
  new NextRequest(URL, {
    method: 'PUT',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('Admin Saturday ride vote settings API (/api/admin/saturday-ride-settings)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    revalidatePath.mockClear();
  });

  it('refuses anyone but the site owner', async () => {
    vi.spyOn(sessionModule, 'verifyOwnerRequest').mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    });
    expect((await GET(new NextRequest(URL))).status).toBe(403);
    expect((await PUT(putRequest({ enabled: false }))).status).toBe(403);
  });

  it('returns the stored settings', async () => {
    asOwner();
    vi.spyOn(settingsModule, 'getSaturdayRideSettings').mockResolvedValue({
      enabled: true,
      updatedAt: '',
    });
    const res = await GET(new NextRequest(URL));
    expect(await res.json()).toEqual({ settings: { enabled: true, updatedAt: '' } });
  });

  it('saves the toggle and revalidates /sondage and /saturday-ride', async () => {
    asOwner();
    const update = vi.spyOn(settingsModule, 'updateSaturdayRideSettings').mockResolvedValue({
      enabled: false,
      updatedAt: '2026-12-08T10:00:00.000Z',
      updatedBy: 'owner-1',
    });
    const res = await PUT(putRequest({ enabled: false }));
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ enabled: false }, 'owner-1');
    expect(revalidatePath).toHaveBeenCalledWith('/sondage');
    expect(revalidatePath).toHaveBeenCalledWith('/saturday-ride');
    expect((await res.json()).settings.enabled).toBe(false);
  });

  it('rejects non-boolean or malformed payloads', async () => {
    asOwner();
    const update = vi.spyOn(settingsModule, 'updateSaturdayRideSettings');
    expect((await PUT(putRequest({ enabled: 'oui' }))).status).toBe(400);
    expect((await PUT(putRequest('{broken'))).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('answers 500 when the save fails', async () => {
    asOwner();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(settingsModule, 'updateSaturdayRideSettings').mockRejectedValue(new Error('rtdb down'));
    expect((await PUT(putRequest({ enabled: false }))).status).toBe(500);
  });
});
