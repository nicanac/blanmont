import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { POST as linkRoute } from '@/app/api/admin/galerie/link/route';
import { POST as datesRoute } from '@/app/api/admin/galerie/dates/route';
import * as adminModule from '@/app/lib/firebase/admin';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as googlePhotosModule from '@/app/lib/googlePhotos';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const authorize = (): void => {
  vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
    authorized: true,
    user: { id: 'admin-1', isAdmin: true },
  } as any);
};

/** Admin SDK stub: reads answer from `data` by path; updates are recorded by path. */
function stubDatabase(data: Record<string, unknown>) {
  const updates: Record<string, unknown[]> = {};
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
    ref: (path: string) => ({
      once: vi.fn().mockResolvedValue({ exists: () => data[path] != null, val: () => data[path] ?? null }),
      update: vi.fn(async (value: unknown) => {
        (updates[path] ??= []).push(value);
      }),
    }),
  } as any);
  return updates;
}

const post = (url: string, body?: unknown) =>
  new NextRequest(`http://localhost:3000${url}`, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(revalidatePath).mockClear();
});

describe('POST /api/admin/galerie/link', () => {
  it('links an album to an existing ride and refreshes the calendar and route sheets', async () => {
    authorize();
    const updates = stubDatabase({ 'galleries/alb_1': { title: 'A' }, 'calendar-events/event_1': { isoDate: '2026-05-23' } });

    const res = await linkRoute(post('/api/admin/galerie/link', { albumId: 'alb_1', eventId: 'event_1' }));
    expect(res.status).toBe(200);
    expect(updates['galleries/alb_1']).toEqual([{ eventId: 'event_1' }]);
    expect(revalidatePath).toHaveBeenCalledWith('/calendrier');
    expect(revalidatePath).toHaveBeenCalledWith('/traces/[id]', 'page');
  });

  it('unlinks with a null ride', async () => {
    authorize();
    const updates = stubDatabase({ 'galleries/alb_1': { title: 'A', eventId: 'event_1' } });
    const res = await linkRoute(post('/api/admin/galerie/link', { albumId: 'alb_1', eventId: null }));
    expect(res.status).toBe(200);
    expect(updates['galleries/alb_1']).toEqual([{ eventId: null }]);
  });

  it('refuses a bad id, an unknown album or ride, and an unauthorised caller', async () => {
    authorize();
    const updates = stubDatabase({ 'galleries/alb_1': { title: 'A' } });
    expect((await linkRoute(post('/api/admin/galerie/link', { albumId: '../x', eventId: 'event_1' }))).status).toBe(400);
    expect((await linkRoute(post('/api/admin/galerie/link', { albumId: 'alb_1', eventId: 'a/b' }))).status).toBe(400);
    expect((await linkRoute(post('/api/admin/galerie/link', { albumId: 'nope', eventId: 'event_1' }))).status).toBe(404);
    expect((await linkRoute(post('/api/admin/galerie/link', { albumId: 'alb_1', eventId: 'event_9' }))).status).toBe(404);
    expect(updates).toEqual({});

    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: false,
      response: new Response('{}', { status: 403 }) as any,
    } as any);
    expect((await linkRoute(post('/api/admin/galerie/link', { albumId: 'alb_1', eventId: 'event_1' }))).status).toBe(403);
  });
});

describe('POST /api/admin/galerie/dates', () => {
  it('dates and reads the videos of the albums never read, marks a dead link as read, and tells what remains', async () => {
    authorize();
    const albums = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [
        `alb_${i}`,
        { title: `A${i}`, externalAlbumUrl: `https://photos.app.goo.gl/x${i}` },
      ])
    );
    Object.assign(albums, {
      alb_done: {
        title: 'Déjà lu',
        externalAlbumUrl: 'https://photos.app.goo.gl/d',
        takenCheckedAt: '2026-12-01T00:00:00Z',
        videosCheckedAt: '2026-12-01T00:00:00Z',
      },
      alb_cloud: { title: 'OneDrive', externalAlbumUrl: 'https://onedrive.live.com/x' },
    });
    const updates = stubDatabase({ galleries: albums });
    vi.spyOn(googlePhotosModule, 'resolveGooglePhotosAlbum').mockImplementation(async (link: string) => {
      if (link.endsWith('x1')) throw new Error('Album Google Photos inaccessible');
      return { coverUrl: 'c', images: ['c'], videos: ['c'], takenFrom: '2026-05-23', takenTo: '2026-05-24' };
    });

    const res = await datesRoute(post('/api/admin/galerie/dates'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ checked: 6, dated: 5, remaining: 2 });
    expect(updates['galleries/alb_0']?.[0]).toMatchObject({
      takenFrom: '2026-05-23',
      takenTo: '2026-05-24',
      videos: ['c'],
      videosCheckedAt: expect.any(String),
    });
    expect(updates['galleries/alb_1']?.[0]).toEqual({
      takenCheckedAt: expect.any(String),
      videosCheckedAt: expect.any(String),
    });
    expect(updates['galleries/alb_done']).toBeUndefined();
    expect(updates['galleries/alb_cloud']).toBeUndefined();
  });

  it('reads the videos of an album that was dated before videos were read', async () => {
    authorize();
    const updates = stubDatabase({
      galleries: {
        alb_dated: { title: 'Daté', externalAlbumUrl: 'https://photos.app.goo.gl/d', takenCheckedAt: '2026-12-01T00:00:00Z' },
      },
    });
    vi.spyOn(googlePhotosModule, 'resolveGooglePhotosAlbum').mockResolvedValue({
      coverUrl: 'c',
      images: ['c', 'v'],
      videos: ['v'],
    });

    const res = await datesRoute(post('/api/admin/galerie/dates'));
    expect(await res.json()).toEqual({ checked: 1, dated: 0, remaining: 0 });
    expect(updates['galleries/alb_dated']?.[0]).toMatchObject({ videos: ['v'], videosCheckedAt: expect.any(String) });
  });
});
