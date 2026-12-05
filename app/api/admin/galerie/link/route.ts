import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { readAlbumLink } from '@/app/lib/album-links';
import { RecordIdSchema } from '@/app/lib/validation';

/**
 * Links an album to a calendar ride, or unlinks it (`eventId: null`), from the ride's sheet in
 * the calendar. Body `{ albumId, eventId }`. Both records must exist; nothing else of the album
 * changes. The calendar and the route sheets that print the album are refreshed.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  const body = (await request.json().catch(() => null)) as { albumId?: unknown; eventId?: unknown } | null;
  const albumId = RecordIdSchema.safeParse(body?.albumId);
  if (!albumId.success) {
    return NextResponse.json({ error: 'Identifiant d’album invalide.' }, { status: 400 });
  }
  const link = readAlbumLink(body?.eventId ?? null, 'eventId');
  if (!link.ok) {
    return NextResponse.json({ error: link.error }, { status: 400 });
  }
  const eventId = link.value ?? null;

  try {
    const db = getAdminDatabase();
    const albumRef = db.ref(`galleries/${albumId.data}`);
    const [album, event] = await Promise.all([
      albumRef.once('value'),
      eventId ? db.ref(`calendar-events/${eventId}`).once('value') : Promise.resolve(null),
    ]);
    if (!album.exists()) {
      return NextResponse.json({ error: 'Album introuvable.' }, { status: 404 });
    }
    if (eventId && !event?.exists()) {
      return NextResponse.json({ error: 'Sortie introuvable dans le calendrier.' }, { status: 404 });
    }

    // null removes the key in an RTDB update.
    await albumRef.update({ eventId });
    revalidatePath('/calendrier');
    revalidatePath('/traces/[id]', 'page');
    return NextResponse.json({ success: true, albumId: albumId.data, eventId });
  } catch (error) {
    console.error('Error linking album to ride:', error);
    return NextResponse.json({ error: 'Erreur lors de la liaison de l’album.' }, { status: 500 });
  }
}
