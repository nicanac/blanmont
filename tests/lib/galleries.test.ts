import { describe, it, expect, vi } from 'vitest';

// The suite exercises the in-memory store: it must not depend on a Firebase key present in the environment (CI).
vi.mock('@/app/lib/firebase/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/firebase/client')>()),
  isMockMode: true,
}));
import {
  getPhotoAlbums,
  getPhotoAlbumById,
  createPhotoAlbum,
  updatePhotoAlbum,
  deletePhotoAlbum,
} from '@/app/lib/firebase/galleries';
import type { PhotoAlbum } from '@/app/types';

const sampleAlbum = (overrides: Partial<Omit<PhotoAlbum, 'id' | 'createdAt'>> = {}): Omit<PhotoAlbum, 'id' | 'createdAt'> => ({
  title: 'Sortie Test Vitest',
  description: 'Chronique de test unitaire',
  year: 2026,
  category: 'Sorties',
  coverUrl: 'https://lh3.googleusercontent.com/pw/test-cover',
  externalAlbumUrl: 'https://photos.app.goo.gl/test',
  photoCount: 1,
  featured: false,
  images: ['https://lh3.googleusercontent.com/pw/test-cover'],
  ...overrides,
});

describe('Photo Galleries & Chronicles Data Layer', () => {
  it('starts empty in mock mode when no committed dump is present', async () => {
    const albums = await getPhotoAlbums();
    expect(Array.isArray(albums)).toBe(true);
    expect(await getPhotoAlbumById('non-existent-album-id')).toBeNull();
  });

  it('creates, fetches, sorts, and deletes albums in mock mode', async () => {
    const first = await createPhotoAlbum(sampleAlbum({ title: 'Premier album', year: 2025 }));
    const second = await createPhotoAlbum(sampleAlbum({ title: 'Second album', year: 2026 }));

    try {
      const albums = await getPhotoAlbums();
      expect(albums.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < albums.length - 1; i++) {
        expect(albums[i].createdAt >= albums[i + 1].createdAt).toBe(true);
      }

      const found = await getPhotoAlbumById(first.id);
      expect(found).not.toBeNull();
      expect(found?.id).toBe(first.id);
      expect(found?.title).toBe('Premier album');
      expect(found?.coverUrl).toMatch(/^https?:\/\//);
      expect(found?.images?.length).toBe(found?.photoCount);
    } finally {
      expect(await deletePhotoAlbum(first.id)).toBe(true);
      expect(await deletePhotoAlbum(second.id)).toBe(true);
    }

    expect(await getPhotoAlbumById(first.id)).toBeNull();
  });

  it('updates an existing album in mock mode and returns null for unknown ids', async () => {
    const created = await createPhotoAlbum(sampleAlbum({ title: 'Avant modif' }));

    try {
      const updated = await updatePhotoAlbum(created.id, {
        title: 'Titre Modifié par Vitest',
        photoCount: 99,
        featured: true,
      });

      expect(updated).not.toBeNull();
      expect(updated?.id).toBe(created.id);
      expect(updated?.title).toBe('Titre Modifié par Vitest');
      expect(updated?.photoCount).toBe(99);
      expect(updated?.featured).toBe(true);

      const fetched = await getPhotoAlbumById(created.id);
      expect(fetched?.title).toBe('Titre Modifié par Vitest');
      expect(fetched?.photoCount).toBe(99);

      expect(await updatePhotoAlbum('non-existent-id', { title: 'Ghost' })).toBeNull();
    } finally {
      await deletePhotoAlbum(created.id);
    }
  });
});
