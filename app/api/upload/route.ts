import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/app/lib/auth/session';
import { canAccessSection } from '@/app/lib/auth/admin-access';
import { isSimulationDryRunError } from '@/app/lib/auth/simulation-guard';
import type { AdminSectionId } from '@/app/constants/admin-sections';
import { uploadImageToCloudinary, isCloudinaryConfigured } from '@/app/lib/cloudinary';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const SAFE_UPLOAD_PATH = /^[a-zA-Z0-9._/-]+$/;
const FOLDER_SECTION_MAP: Record<string, AdminSectionId> = {
  blog: 'blog',
  equipment: 'equipements',
  hero: 'hero',
  members: 'members',
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getSessionUserFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: 'Non authentifié. Veuillez vous connecter.' },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const rawFile = formData.get('file');
    const rawPath = formData.get('path');

    if (!(rawFile instanceof File) || typeof rawPath !== 'string' || !rawPath.trim()) {
      return NextResponse.json(
        { error: 'Missing file or path' },
        { status: 400 }
      );
    }

    const path = rawPath.trim();
    if (
      path.startsWith('/') ||
      path.includes('\\') ||
      path.includes('..') ||
      !SAFE_UPLOAD_PATH.test(path)
    ) {
      return NextResponse.json(
        { error: 'Chemin de téléversement invalide.' },
        { status: 400 }
      );
    }

    const segments = path.split('/');
    if (segments.length < 2 || segments.some((s) => !s || s === '.' || s === '..')) {
      return NextResponse.json(
        { error: 'Chemin de téléversement invalide.' },
        { status: 400 }
      );
    }

    const requiredSection = FOLDER_SECTION_MAP[segments[0]];
    if (!requiredSection) {
      return NextResponse.json(
        { error: 'Dossier de destination non autorisé.' },
        { status: 400 }
      );
    }

    const allowed = await canAccessSection(session, requiredSection);
    if (!allowed) {
      return NextResponse.json(
        { error: 'Accès refusé pour ce dossier.' },
        { status: 403 }
      );
    }

    if (rawFile.size <= 0 || rawFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'La taille du fichier doit être inférieure à 10 Mo.' },
        { status: 400 }
      );
    }

    const mimeType = rawFile.type.toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return NextResponse.json(
        { error: 'Format d’image non pris en charge (JPEG, PNG, WebP, GIF, AVIF uniquement).' },
        { status: 400 }
      );
    }

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        { error: 'Cloudinary not configured' },
        { status: 500 }
      );
    }

    // Extract folder and filename from path
    // Path format: "blog/uploads/2026-02-06-filename.jpg"
    const filename = segments.pop()?.replace(/\.[^/.]+$/, '') || 'upload';
    const folder = segments.join('/');

    const result = await uploadImageToCloudinary(rawFile, {
      folder,
      publicId: filename,
      resourceType: 'image',
      overwrite: false,
    });

    return NextResponse.json({
      url: result.secure_url,
      publicId: result.public_id,
    });
  } catch (error: unknown) {
    if (isSimulationDryRunError(error)) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: 'Erreur lors du téléversement.' },
      { status: 500 }
    );
  }
}
