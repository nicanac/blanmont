import { NextRequest, NextResponse } from 'next/server';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { readSharedAlbum } from '@/app/lib/practice-club/album';

/** Checks an album link as soon as it is typed in the wizard and returns its cover and photos. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'galerie');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  const { url } = await request.json().catch(() => ({ url: '' }));
  try {
    const album = await readSharedAlbum(String(url ?? ''));
    return NextResponse.json({ ...album, photoCount: album.images.length });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }
}
