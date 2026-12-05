import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  GET as getHeroRoute,
  POST as postHeroRoute,
  PUT as putHeroRoute,
} from '@/app/api/admin/hero/route';
import {
  GET as getGalerieRoute,
  POST as postGalerieRoute,
  PUT as putGalerieRoute,
  DELETE as deleteGalerieRoute,
} from '@/app/api/admin/galerie/route';
import * as heroModule from '@/app/lib/firebase/hero';
import * as galleriesModule from '@/app/lib/firebase/galleries';
import * as googlePhotosModule from '@/app/lib/googlePhotos';
import * as adminAccessModule from '@/app/lib/auth/admin-access';

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('Admin Hero & Galerie API Endpoints', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Hero API (/api/admin/hero)', () => {
    it('GET returns hero settings', async () => {
      const mockSettings = { badge: 'Peloton Blanmont' };
      vi.spyOn(heroModule, 'getHeroSettings').mockResolvedValue(mockSettings as any);
      const guard = vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/hero');
      const res = await getHeroRoute(req);
      expect(guard).toHaveBeenCalledWith(req, 'hero');
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.badge).toBe('Peloton Blanmont');
    });

    it('POST & PUT update hero settings when admin authorized', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const updated = { badge: 'Nouveau Badge' };
      vi.spyOn(heroModule, 'updateHeroSettings').mockResolvedValue(updated as any);

      const req = new NextRequest('http://localhost:3000/api/admin/hero', {
        method: 'POST',
        body: JSON.stringify({ badge: 'Nouveau Badge' }),
      });

      const res = await postHeroRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.settings.badge).toBe('Nouveau Badge');

      // Verify PUT delegates to POST with separate request
      const putReq = new NextRequest('http://localhost:3000/api/admin/hero', {
        method: 'PUT',
        body: JSON.stringify({ badge: 'Nouveau Badge' }),
      });
      const putRes = await putHeroRoute(putReq);
      expect(putRes.status).toBe(200);
    });
  });

  describe('Galerie API (/api/admin/galerie)', () => {
    it('GET returns list of photo albums', async () => {
      const mockAlbums = [{ id: 'alb-1', title: 'Sortie Ardennes' }];
      vi.spyOn(galleriesModule, 'getPhotoAlbums').mockResolvedValue(mockAlbums as any);
      const guard = vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie');
      const res = await getGalerieRoute(req);
      expect(guard).toHaveBeenCalledWith(req, 'galerie');
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.albums).toHaveLength(1);
      expect(data.albums[0].title).toBe('Sortie Ardennes');
    });

    it('POST rejects with 400 when required fields are missing', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({ title: 'Titre seul' }), // missing coverUrl & category
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Titre, URL de couverture et catégorie sont requis/);
    });

    it('POST creates album when valid', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const newAlb = { id: 'alb-new', title: 'Stage Provence', isPublic: true };
      const createSpy = vi.spyOn(galleriesModule, 'createPhotoAlbum').mockResolvedValue(newAlb as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Stage Provence',
          coverUrl: 'https://example.com/cover.jpg',
          category: 'Sorties',
          isPublic: true,
        }),
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.album.title).toBe('Stage Provence');
      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ isPublic: true }));
    });

    it('POST stores the ride and trace links and refreshes the route sheets', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      const createSpy = vi
        .spyOn(galleriesModule, 'createPhotoAlbum')
        .mockImplementation(async (a) => ({ ...a, id: 'alb-new', createdAt: '' }));
      const { revalidatePath } = await import('next/cache');

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Mur de Huy',
          coverUrl: 'https://example.com/cover.jpg',
          category: 'Sorties',
          eventId: 'event_1700000000000',
          traceId: '',
        }),
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(200);
      const stored = createSpy.mock.calls[0][0];
      expect(stored).toMatchObject({ eventId: 'event_1700000000000' });
      expect(stored).not.toHaveProperty('traceId');
      expect(revalidatePath).toHaveBeenCalledWith('/traces/[id]', 'page');
    });

    it('POST refuses a link that is not a record id', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      const createSpy = vi.spyOn(galleriesModule, 'createPhotoAlbum');

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Mur de Huy',
          coverUrl: 'https://example.com/cover.jpg',
          category: 'Sorties',
          traceId: '../members',
        }),
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/parcours invalide/);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('PUT removes an emptied link and keeps a link that is not sent', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      const updateSpy = vi
        .spyOn(galleriesModule, 'updatePhotoAlbum')
        .mockImplementation(async (id, a) => ({ ...(a as any), id }));

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({
          id: 'alb-1',
          title: 'Mur de Huy',
          coverUrl: 'https://example.com/cover.jpg',
          category: 'Sorties',
          eventId: '',
        }),
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(200);
      const patch = updateSpy.mock.calls[0][1] as Record<string, unknown>;
      expect(patch.eventId).toBeNull();
      expect(patch).not.toHaveProperty('traceId');
    });

    it('POST reads a Google Photos share link: real cover, photos and count', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      vi.spyOn(googlePhotosModule, 'resolveGooglePhotosAlbum').mockResolvedValue({
        coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
        images: ['https://lh3.googleusercontent.com/pw/cover', 'https://lh3.googleusercontent.com/pw/p2'],
      });
      const createSpy = vi
        .spyOn(galleriesModule, 'createPhotoAlbum')
        .mockImplementation(async (a) => ({ ...a, id: 'alb-new', createdAt: '' }));

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Vers le Cauberg',
          category: 'Sorties',
          coverUrl: 'https://photos.app.goo.gl/cover-link',
          externalAlbumUrl: '',
          photoCount: 20,
        }),
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(200);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
          externalAlbumUrl: 'https://photos.app.goo.gl/cover-link',
          photoCount: 2,
          images: ['https://lh3.googleusercontent.com/pw/cover', 'https://lh3.googleusercontent.com/pw/p2'],
        })
      );
    });

    it('POST refuses a broken Google Photos link when there is no real cover', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);
      vi.spyOn(googlePhotosModule, 'resolveGooglePhotosAlbum').mockRejectedValue(
        new Error('Album Google Photos inaccessible')
      );
      const createSpy = vi.spyOn(galleriesModule, 'createPhotoAlbum');

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Vers le Cauberg',
          category: 'Sorties',
          externalAlbumUrl: 'https://photos.app.goo.gl/dead',
        }),
      });

      const res = await postGalerieRoute(req);
      expect(res.status).toBe(422);
      expect((await res.json()).error).toMatch(/inaccessible/);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('PUT rejects with 401 when unauthorized', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: false,
        response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) as any,
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({ id: 'alb-1', title: 'Nouveau' }),
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(401);
    });

    it('PUT rejects with 400 when id is missing', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({ title: 'Titre', coverUrl: 'https://example.com/c.jpg', category: 'Sorties' }),
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Album ID requis/);
    });

    it('PUT rejects with 400 when required fields are missing', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({ id: 'alb-1', title: 'Titre seul' }), // missing coverUrl & category
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Titre, URL de couverture et catégorie sont requis/);
    });

    it('PUT returns 404 when album is not found', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      vi.spyOn(galleriesModule, 'updatePhotoAlbum').mockResolvedValue(null);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({
          id: 'non-existent',
          title: 'Album Titre',
          coverUrl: 'https://example.com/c.jpg',
          category: 'Sorties',
        }),
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(404);
      const data = await res.json();
      expect(data.error).toMatch(/Album introuvable/);
    });

    it('PUT updates album when valid', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const updatedAlb = { id: 'alb-1', title: 'Titre Modifié', category: 'Sorties' };
      vi.spyOn(galleriesModule, 'updatePhotoAlbum').mockResolvedValue(updatedAlb as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie', {
        method: 'PUT',
        body: JSON.stringify({
          id: 'alb-1',
          title: 'Titre Modifié',
          coverUrl: 'https://example.com/new-cover.jpg',
          category: 'Sorties',
          year: 2026,
          photoCount: 15,
          isPublic: false,
        }),
      });

      const res = await putGalerieRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.album.title).toBe('Titre Modifié');
      expect(galleriesModule.updatePhotoAlbum).toHaveBeenCalledWith(
        'alb-1',
        expect.objectContaining({
          title: 'Titre Modifié',
          coverUrl: 'https://example.com/new-cover.jpg',
          category: 'Sorties',
          isPublic: false,
        })
      );
    });

    it('DELETE returns 400 if album id is missing in searchParams', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie'); // no ?id=
      const res = await deleteGalerieRoute(req);
      expect(res.status).toBe(400);
    });

    it('DELETE deletes album when id is present', async () => {
      vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
        authorized: true,
        user: { id: 'admin-1', isAdmin: true },
      } as any);

      vi.spyOn(galleriesModule, 'deletePhotoAlbum').mockResolvedValue(true);

      const req = new NextRequest('http://localhost:3000/api/admin/galerie?id=alb-123');
      const res = await deleteGalerieRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(galleriesModule.deletePhotoAlbum).toHaveBeenCalledWith('alb-123');
    });
  });
});
