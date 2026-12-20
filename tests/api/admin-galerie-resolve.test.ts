import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const verifySectionRequest = vi.fn();
const resolveGooglePhotosAlbum = vi.fn();

vi.mock('@/app/lib/auth/admin-access', () => ({
  verifySectionRequest: (...args: unknown[]) => verifySectionRequest(...args),
}));

vi.mock('@/app/lib/googlePhotos', () => ({
  resolveGooglePhotosAlbum: (...args: unknown[]) => resolveGooglePhotosAlbum(...args),
}));

import { POST } from '@/app/api/admin/galerie/resolve/route';

const post = (body: unknown): NextRequest =>
  new NextRequest('http://localhost:3000/api/admin/galerie/resolve', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

describe('POST /api/admin/galerie/resolve', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifySectionRequest.mockResolvedValue({ authorized: true, session: { id: 'admin-1' } });
  });

  it('forwards 401/403 from verifySectionRequest', async () => {
    verifySectionRequest.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }),
    });
    expect((await POST(post({ url: 'https://photos.app.goo.gl/abc' }))).status).toBe(401);
    expect(resolveGooglePhotosAlbum).not.toHaveBeenCalled();

    verifySectionRequest.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ error: 'Accès refusé.' }, { status: 403 }),
    });
    expect((await POST(post({ url: 'https://photos.app.goo.gl/abc' }))).status).toBe(403);
  });

  it('returns 422 when album resolution fails', async () => {
    resolveGooglePhotosAlbum.mockRejectedValueOnce(new Error('Lien Google Photos invalide.'));
    const res = await POST(post({ url: 'https://evil.example/nope' }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Lien Google Photos invalide.' });
  });

  it('returns cover, images, and photoCount for a valid album', async () => {
    resolveGooglePhotosAlbum.mockResolvedValueOnce({
      coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
      images: ['https://lh3.googleusercontent.com/pw/1', 'https://lh3.googleusercontent.com/pw/2'],
    });
    const res = await POST(post({ url: 'https://photos.app.goo.gl/valid' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
      images: ['https://lh3.googleusercontent.com/pw/1', 'https://lh3.googleusercontent.com/pw/2'],
      photoCount: 2,
    });
  });
});
