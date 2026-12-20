import { PhotoAlbum } from '../../types';
import { isMockMode, getFirebaseDatabase, ref, get, set, update, snapshotToArray } from './client';

// No committed album dump: Firebase RTDB is the single source of truth.
const INITIAL_ALBUMS: PhotoAlbum[] = [];

export async function getPhotoAlbums(): Promise<PhotoAlbum[]> {
  if (isMockMode) {
    return [...INITIAL_ALBUMS].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  try {
    let snapshot;

    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('galleries').once('value');
    } else {
      const db = getFirebaseDatabase();
      snapshot = await get(ref(db, 'galleries'));
    }

    if (!snapshot.exists()) {
      // Seed initial albums if node is empty
      if (typeof window === 'undefined') {
        const { getAdminDatabase } = await import('./admin');
        const db = getAdminDatabase();
        const seedMap = INITIAL_ALBUMS.reduce((acc, album) => {
          acc[album.id] = album;
          return acc;
        }, {} as Record<string, PhotoAlbum>);
        await db.ref('galleries').set(seedMap);
      }
      return INITIAL_ALBUMS;
    }

    const albums = snapshotToArray<PhotoAlbum>(snapshot);
    return albums.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    console.error('Failed to fetch photo albums:', error);
    return INITIAL_ALBUMS;
  }
}

export async function getPhotoAlbumById(id: string): Promise<PhotoAlbum | null> {
  if (isMockMode) {
    return INITIAL_ALBUMS.find((a) => a.id === id) || null;
  }

  try {
    let snapshot;

    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref(`galleries/${id}`).once('value');
    } else {
      const db = getFirebaseDatabase();
      snapshot = await get(ref(db, `galleries/${id}`));
    }

    if (snapshot.exists()) {
      return snapshot.val() as PhotoAlbum;
    }

    return INITIAL_ALBUMS.find((a) => a.id === id) || null;
  } catch (error) {
    console.error(`Failed to fetch photo album ${id}:`, error);
    return INITIAL_ALBUMS.find((a) => a.id === id) || null;
  }
}

let lastAlbumStamp = 0;

/**
 * `album_<ms>`: the creation day is read back from the id (see trace-links), so it stays a millisecond
 * stamp. Two albums made in the same millisecond used to share one id; the stamp now only moves forward.
 */
function nextAlbumId(): string {
  lastAlbumStamp = Math.max(Date.now(), lastAlbumStamp + 1);
  return `album_${lastAlbumStamp}`;
}

export async function createPhotoAlbum(data: Omit<PhotoAlbum, 'id' | 'createdAt'>): Promise<PhotoAlbum> {
  const id = nextAlbumId();
  const album: PhotoAlbum = {
    ...data,
    id,
    createdAt: new Date().toISOString(),
  };

  if (isMockMode) {
    INITIAL_ALBUMS.unshift(album);
    return album;
  }

  if (typeof window === 'undefined') {
    const { getAdminDatabase } = await import('./admin');
    const db = getAdminDatabase();
    await db.ref(`galleries/${id}`).set(album);
  } else {
    const db = getFirebaseDatabase();
    await set(ref(db, `galleries/${id}`), album);
  }

  return album;
}

export async function deletePhotoAlbum(id: string): Promise<boolean> {
  if (isMockMode) {
    const idx = INITIAL_ALBUMS.findIndex((a) => a.id === id);
    if (idx >= 0) INITIAL_ALBUMS.splice(idx, 1);
    return true;
  }

  try {
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      await db.ref(`galleries/${id}`).remove();
    } else {
      const db = getFirebaseDatabase();
      await set(ref(db, `galleries/${id}`), null);
    }
    return true;
  } catch (error) {
    console.error('Failed to delete photo album:', error);
    return false;
  }
}

export async function updatePhotoAlbum(
  id: string,
  data: Partial<Omit<PhotoAlbum, 'id' | 'createdAt'>>
): Promise<PhotoAlbum | null> {
  if (isMockMode) {
    const idx = INITIAL_ALBUMS.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    INITIAL_ALBUMS[idx] = {
      ...INITIAL_ALBUMS[idx],
      ...data,
    };
    return INITIAL_ALBUMS[idx];
  }

  try {
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      const nodeRef = db.ref(`galleries/${id}`);
      const snapshot = await nodeRef.once('value');
      if (!snapshot.exists()) return null;
      await nodeRef.update(data);
      const updatedSnapshot = await nodeRef.once('value');
      return { id, ...updatedSnapshot.val() } as PhotoAlbum;
    } else {
      const db = getFirebaseDatabase();
      const albumRef = ref(db, `galleries/${id}`);
      const snapshot = await get(albumRef);
      if (!snapshot.exists()) return null;
      await update(albumRef, data);
      const updatedSnapshot = await get(albumRef);
      return { id, ...updatedSnapshot.val() } as PhotoAlbum;
    }
  } catch (error) {
    console.error(`Failed to update photo album ${id}:`, error);
    return null;
  }
}

