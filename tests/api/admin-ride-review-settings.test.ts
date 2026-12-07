import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { GET, PUT } from '@/app/api/admin/ride-review-settings/route';
import * as settingsModule from '@/app/lib/firebase/ride-review-settings';
import * as sessionModule from '@/app/lib/auth/session';
import { normalizeRideReviewSettings } from '@/app/lib/ride-review-settings';

const URL = 'http://localhost:3000/api/admin/ride-review-settings';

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

describe('Admin post-ride review settings API (/api/admin/ride-review-settings)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('refuses anyone but the site owner', async () => {
    vi.spyOn(sessionModule, 'verifyOwnerRequest').mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    });
    expect((await GET(new NextRequest(URL))).status).toBe(403);
    expect((await PUT(putRequest({ closeWeekday: 4 }))).status).toBe(403);
  });

  it('returns the stored settings', async () => {
    asOwner();
    vi.spyOn(settingsModule, 'getRideReviewSettings').mockResolvedValue({
      closeWeekday: 4,
      updatedAt: '',
    });
    const res = await GET(new NextRequest(URL));
    expect(await res.json()).toEqual({ settings: { closeWeekday: 4, updatedAt: '' } });
  });

  it('saves a closing weekday with who changed it', async () => {
    asOwner();
    const update = vi.spyOn(settingsModule, 'updateRideReviewSettings').mockResolvedValue({
      closeWeekday: 6,
      updatedAt: '2026-12-07T10:00:00.000Z',
      updatedBy: 'owner-1',
    });
    const res = await PUT(putRequest({ closeWeekday: 6 }));
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ closeWeekday: 6 }, 'owner-1');
    expect((await res.json()).settings.closeWeekday).toBe(6);
  });

  it('rejects a weekday outside 0–6 or a broken body', async () => {
    asOwner();
    const update = vi.spyOn(settingsModule, 'updateRideReviewSettings');
    expect((await PUT(putRequest({ closeWeekday: 7 }))).status).toBe(400);
    expect((await PUT(putRequest({ closeWeekday: 'jeudi' }))).status).toBe(400);
    expect((await PUT(putRequest('{nope'))).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('answers 500 when the save fails', async () => {
    asOwner();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(settingsModule, 'updateRideReviewSettings').mockRejectedValue(new Error('rtdb down'));
    expect((await PUT(putRequest({ closeWeekday: 4 }))).status).toBe(500);
  });
});

describe('normalizeRideReviewSettings', () => {
  it('defaults to Thursday when nothing valid is stored', () => {
    expect(normalizeRideReviewSettings(null)).toEqual({ closeWeekday: 4, updatedAt: '' });
    expect(normalizeRideReviewSettings({ closeWeekday: 12 }).closeWeekday).toBe(4);
  });

  it('keeps a valid weekday and its audit fields', () => {
    expect(
      normalizeRideReviewSettings({ closeWeekday: 0, updatedAt: '2026-12-07', updatedBy: 'u1' })
    ).toEqual({ closeWeekday: 0, updatedAt: '2026-12-07', updatedBy: 'u1' });
  });
});
