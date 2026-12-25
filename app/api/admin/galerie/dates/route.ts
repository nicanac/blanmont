import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { albumNeedsRead, photoDayFields, photoVideoFields } from '@/app/lib/googlePhotos';
import { readSharedAlbum } from '@/app/lib/practice-club/album';
import type { PhotoAlbum } from '@/app/types';

/** Albums read per call: each read fetches a Google Photos page (~1 MB, up to 10 s). */
const BATCH = 6;

/** Albums with a Google Photos link that were never read for their photo days or their videos. */
function albumsToDate(albums: Record<string, Partial<PhotoAlbum> | null>): string[] {
  return Object.entries(albums)
    .filter(([, a]) => a && albumNeedsRead(a))
    .map(([id]) => id)
    .sort();
}

/**
 * Reads the albums created before photo days and videos were read (one batch per call; the admin
 * page calls again while `remaining` > 0). Each album gets the days its photos were taken and the
 * videos it holds, and `takenCheckedAt` / `videosCheckedAt` either way, so a dead link is not
 * fetched again. Body: none.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const db = getAdminDatabase();
    const snapshot = await db.ref('galleries').once('value');
    const albums = (snapshot.val() ?? {}) as Record<string, Partial<PhotoAlbum> | null>;
    const pending = albumsToDate(albums);
    const batch = pending.slice(0, BATCH);

    let dated = 0;
    await Promise.all(
      batch.map(async (id) => {
        let fields: Record<string, string | string[]>;
        try {
          const album = await readSharedAlbum(String(albums[id]?.externalAlbumUrl));
          fields = { ...photoDayFields(album), ...photoVideoFields(album) };
          if (fields.takenFrom) dated += 1;
        } catch {
          fields = { ...photoDayFields({}), ...photoVideoFields({}) };
        }
        await db.ref(`galleries/${id}`).update(fields);
      })
    );

    if (batch.length > 0) revalidatePath('/calendrier');
    return NextResponse.json({ checked: batch.length, dated, remaining: pending.length - batch.length });
  } catch (error) {
    console.error('Error dating albums:', error);
    return NextResponse.json({ error: 'Erreur lors de la lecture des dates des albums.' }, { status: 500 });
  }
}
