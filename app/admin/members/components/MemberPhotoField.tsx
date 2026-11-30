'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowsUpDownIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import {
  parseVerticalPosition,
  formatVerticalPosition,
  VERTICAL_PRESETS,
} from '@/app/lib/imagePosition';

interface MemberPhotoFieldProps {
  photoUrl: string;
  photoPosition: string;
  /** Receives only the keys that changed. */
  onChange: (patch: { photoUrl?: string; photoPosition?: string }) => void;
  /** Storage path for an uploaded file (`members/{id}/avatar-{timestamp}.jpg`). */
  buildUploadPath: (timestamp: number) => string;
}

/**
 * Portrait block shared by the create and edit member forms: 4:5 preview, uploader,
 * manual URL and vertical framing. One component so both forms stay field-for-field identical (#287).
 */
export default function MemberPhotoField({
  photoUrl,
  photoPosition,
  onChange,
  buildUploadPath,
}: MemberPhotoFieldProps): React.ReactElement {
  const { uploadImage, isUploading, progress } = useImageUpload();

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImage(file, buildUploadPath(Date.now()));
      onChange({ photoUrl: url });
      toast.success('Photo mise à jour avec succès !');
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error("Erreur lors du téléchargement de l'image");
    }
  };

  return (
    <div className="md:col-span-2 space-y-4 pt-2 border-t border-line">
      <div className="flex items-center justify-between">
        <label htmlFor="photoUrl" className="block text-xs sm:text-sm font-semibold text-ink">
          Photo de profil &amp; Cadrage
        </label>
        <Link href="/admin/members/photos" className="text-xs font-semibold text-brand hover:underline">
          Ouvrir l&apos;atelier de cadrage global →
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
        {/* 4:5 Portrait Live Preview */}
        <div className="sm:col-span-1">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-3 mb-1.5">Aperçu rendu /members (4:5)</p>
          <div className="relative aspect-[4/5] w-full max-w-[200px] mx-auto sm:mx-0 overflow-hidden rounded-lg border border-line bg-night-2 shadow-xs">
            {photoUrl ? (
              <Image
                src={photoUrl}
                alt="Aperçu photo"
                fill
                unoptimized
                sizes="200px"
                style={{ objectPosition: photoPosition || 'center center' }}
                className="object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center text-xs font-semibold text-snow-3">
                Aucune photo
              </div>
            )}
            <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-mono font-bold text-white">
              {parseVerticalPosition(photoPosition)}% Y
            </span>
          </div>
        </div>

        {/* Upload & Position Controls */}
        <div className="sm:col-span-2 space-y-4">
          <div className="flex flex-col gap-3">
            <input
              id="member-photo-file-upload"
              type="file"
              accept="image/*"
              aria-label="Téléverser une nouvelle photo de profil"
              onChange={handleImageSelect}
              disabled={isUploading}
              className="block w-full text-xs text-ink-3 file:mr-4 file:rounded-md file:border file:border-line file:bg-paper file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink hover:file:bg-paper-2 cursor-pointer"
            />

            {isUploading && (
              <div className="h-1.5 w-full rounded-full bg-paper-2 overflow-hidden">
                <div
                  className="h-full bg-brand transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            <input
              type="text"
              id="photoUrl"
              aria-label="URL manuelle de la photo du membre"
              placeholder="Ou entrer une URL manuelle (https://...)"
              value={photoUrl}
              onChange={(e) => onChange({ photoUrl: e.target.value })}
              className="w-full rounded-md border border-line bg-white px-3.5 py-2 text-xs text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition-colors shadow-xs"
            />
          </div>

          {/* Positioning slider and presets */}
          {photoUrl && (
            <div className="rounded-md border border-line bg-paper p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink flex items-center gap-1.5">
                  <ArrowsUpDownIcon className="h-3.5 w-3.5 text-brand" />
                  <span>Alignement vertical</span>
                </span>
                <span className="font-mono font-bold text-brand">{parseVerticalPosition(photoPosition)}%</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {VERTICAL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ photoPosition: preset.position })}
                    className={`rounded px-2.5 py-1 text-xs font-semibold uppercase tracking-wider border transition-colors ${
                      Math.abs(parseVerticalPosition(photoPosition) - preset.percent) <= 12
                        ? 'bg-ink text-white border-ink'
                        : 'bg-white text-ink border-line hover:bg-paper-2'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <input
                id="member-photo-vertical-position"
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label="Ajuster l'alignement vertical de la photo"
                value={parseVerticalPosition(photoPosition)}
                onChange={(e) => onChange({ photoPosition: formatVerticalPosition(Number(e.target.value)) })}
                className="w-full accent-brand cursor-pointer"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
