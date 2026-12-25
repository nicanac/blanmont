import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { createPhotoAlbum, deletePhotoAlbum, getPhotoAlbums, updatePhotoAlbum } from '@/app/lib/firebase/galleries';
import { isGooglePhotosShareUrl, photoDayFields, photoVideoFields } from '@/app/lib/googlePhotos';
import { readSharedAlbum } from '@/app/lib/practice-club/album';
import { readAlbumLink } from '@/app/lib/album-links';

/**
 * The ride and trace links sent with an album (`eventId`, `traceId`): `link` holds the fields to
 * store, `null` meaning "remove". A field not sent is left out, so an older client keeps the links.
 */
function readAlbumLinks(
  data: { eventId?: unknown; traceId?: unknown }
): { ok: true; link: { eventId?: string | null; traceId?: string | null } } | { ok: false; error: string } {
  const link: { eventId?: string | null; traceId?: string | null } = {};
  for (const field of ['eventId', 'traceId'] as const) {
    const read = readAlbumLink(data[field], field);
    if (!read.ok) return read;
    if (read.value !== undefined) link[field] = read.value;
  }
  return { ok: true, link };
}

/** Route sheets print the albums of their trace and rides: refresh them after an album changes. */
function revalidateTraceSheets(): void {
  revalidatePath('/traces/[id]', 'page');
  // The calendar sheets print the albums of their ride too.
  revalidatePath('/calendrier');
}

/**
 * A Google Photos share link (in the album field, or pasted as the cover) is read here: the album gets its
 * photos, its count and a real image as cover. Throws with a message for the admin when the link is broken
 * and there is no usable cover.
 */
async function resolveAlbumLink(
  coverUrl: string,
  externalAlbumUrl: string
): Promise<{
  coverUrl: string;
  externalAlbumUrl: string;
  images?: string[];
  photoCount?: number;
  /** What the album page tells besides its photos: the days they were taken and the videos (see `photoDayFields`, `photoVideoFields`). */
  read?: Record<string, string | string[]>;
}> {
  const link = isGooglePhotosShareUrl(externalAlbumUrl)
    ? externalAlbumUrl
    : isGooglePhotosShareUrl(coverUrl)
      ? coverUrl
      : '';
  if (!link) return { coverUrl, externalAlbumUrl };

  let album;
  try {
    album = await readSharedAlbum(link);
  } catch (error) {
    // An old album whose link died stays editable while it has a real cover (the wizard already flagged the link).
    if (coverUrl && !isGooglePhotosShareUrl(coverUrl)) return { coverUrl, externalAlbumUrl };
    throw error;
  }
  return {
    coverUrl: coverUrl && !isGooglePhotosShareUrl(coverUrl) ? coverUrl : album.coverUrl,
    externalAlbumUrl: link,
    images: album.images,
    photoCount: album.images.length,
    read: { ...photoDayFields(album), ...photoVideoFields(album) },
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const albums = await getPhotoAlbums();
    return NextResponse.json({ albums });
  } catch (error) {
    console.error('Error fetching albums:', error);
    return NextResponse.json({ error: 'Failed to fetch albums' }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const data = await request.json();
    const { title, description, year, category, coverUrl, externalAlbumUrl, photoCount, featured, isPublic } = data;

    if (!title || !category || (!coverUrl && !isGooglePhotosShareUrl(externalAlbumUrl))) {
      return NextResponse.json(
        { error: 'Titre, URL de couverture et catégorie sont requis.' },
        { status: 400 }
      );
    }

    const links = readAlbumLinks(data);
    if (!links.ok) return NextResponse.json({ error: links.error }, { status: 400 });

    let linked;
    try {
      linked = await resolveAlbumLink(coverUrl || '', externalAlbumUrl || '');
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 422 });
    }

    const newAlbum = await createPhotoAlbum({
      title,
      description: description || '',
      year: Number(year) || new Date().getFullYear(),
      category: category as 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements',
      coverUrl: linked.coverUrl,
      externalAlbumUrl: linked.externalAlbumUrl,
      photoCount: linked.photoCount ?? (Number(photoCount) || 1),
      // RTDB refuses undefined values, so images is only set when the link was read.
      ...(linked.images ? { images: linked.images } : {}),
      ...(linked.read ?? {}),
      featured: Boolean(featured),
      isPublic: Boolean(isPublic),
      // A new album stores only the links it has (RTDB refuses null in a set).
      ...(links.link.eventId ? { eventId: links.link.eventId } : {}),
      ...(links.link.traceId ? { traceId: links.link.traceId } : {}),
    });
    revalidateTraceSheets();

    return NextResponse.json({ success: true, album: newAlbum });
  } catch (error) {
    console.error('Error creating album:', error);
    return NextResponse.json({ error: 'Erreur lors de la création de l’album.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const data = await request.json();
    const { id, title, description, year, category, coverUrl, externalAlbumUrl, photoCount, featured, isPublic } = data;

    if (!id) {
      return NextResponse.json(
        { error: 'Album ID requis pour la modification.' },
        { status: 400 }
      );
    }

    if (!title || !category || (!coverUrl && !isGooglePhotosShareUrl(externalAlbumUrl))) {
      return NextResponse.json(
        { error: 'Titre, URL de couverture et catégorie sont requis.' },
        { status: 400 }
      );
    }

    const links = readAlbumLinks(data);
    if (!links.ok) return NextResponse.json({ error: links.error }, { status: 400 });

    let linked;
    try {
      linked = await resolveAlbumLink(coverUrl || '', externalAlbumUrl || '');
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 422 });
    }

    const updatedAlbum = await updatePhotoAlbum(id, {
      title,
      description: description || '',
      year: Number(year) || new Date().getFullYear(),
      category: category as 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements',
      coverUrl: linked.coverUrl,
      externalAlbumUrl: linked.externalAlbumUrl,
      photoCount: linked.photoCount ?? (Number(photoCount) || 1),
      ...(linked.images ? { images: linked.images } : {}),
      ...(linked.read ?? {}),
      featured: Boolean(featured),
      ...(isPublic !== undefined ? { isPublic: Boolean(isPublic) } : {}),
      // null removes a link in the RTDB update.
      ...(links.link as { eventId?: string; traceId?: string }),
    });

    if (!updatedAlbum) {
      return NextResponse.json({ error: 'Album introuvable ou échec de mise à jour.' }, { status: 404 });
    }
    revalidateTraceSheets();

    return NextResponse.json({ success: true, album: updatedAlbum });
  } catch (error) {
    console.error('Error updating album:', error);
    return NextResponse.json({ error: 'Erreur lors de la mise à jour de l’album.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Album ID requis' }, { status: 400 });
    }

    const success = await deletePhotoAlbum(id);
    if (!success) {
      return NextResponse.json({ error: 'Impossible de supprimer l’album' }, { status: 500 });
    }
    revalidateTraceSheets();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting album:', error);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}

