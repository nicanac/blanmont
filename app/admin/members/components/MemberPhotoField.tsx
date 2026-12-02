'use client';

import React from 'react';
import Image from 'next/image';
import { toast } from 'sonner';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import { AdminFileInput, adminInputClass } from '@/app/admin/components/AdminFields';
import { adminEyebrowClass } from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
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
 * Portrait block shared by the create and edit member forms (side card): 4:5 preview, uploader,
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

  const percent = parseVerticalPosition(photoPosition);

  return (
    <div className="space-y-4">
      {/* 4:5 preview as on /members, with the vertical framing printed on it. */}
      <div className="relative mx-auto aspect-[4/5] w-full max-w-44 overflow-hidden rounded-md border border-line bg-night-2 dark:border-night-line">
        {photoUrl ? (
          <Image
            src={photoUrl}
            alt="Aperçu photo"
            fill
            unoptimized
            sizes="176px"
            style={{ objectPosition: photoPosition || 'center center' }}
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-snow-3">
            Aucune photo
          </div>
        )}
        <span className="absolute bottom-2 right-2 rounded-sm bg-night/80 px-1.5 py-0.5 font-narrow text-xs font-bold tabular-nums text-white">
          {percent}% Y
        </span>
      </div>

      <AdminFileInput
        id="member-photo-file-upload"
        accept="image/*"
        aria-label="Téléverser une nouvelle photo de profil"
        onChange={handleImageSelect}
        disabled={isUploading}
      />

      {isUploading && (
        <div
          role="progressbar"
          aria-label="Téléversement de la photo"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2 dark:bg-night-3"
        >
          <div className="h-full bg-brand transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
      )}

      <input
        type="text"
        id="photoUrl"
        aria-label="URL manuelle de la photo du membre"
        placeholder="Ou entrer une URL manuelle (https://...)"
        value={photoUrl}
        onChange={(e) => onChange({ photoUrl: e.target.value })}
        className={adminInputClass}
      />

      {/* Vertical framing: presets and a fine slider. */}
      {photoUrl && (
        <div className="space-y-2.5 border-t border-line pt-3 dark:border-night-line">
          <div className="flex items-center justify-between">
            <span className={adminEyebrowClass}>Alignement vertical</span>
            <span className="font-narrow text-xs font-bold tabular-nums text-ink dark:text-snow">{percent}%</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VERTICAL_PRESETS.map((preset) => {
              const active = Math.abs(percent - preset.percent) <= 12;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ photoPosition: preset.position })}
                  className={cn(
                    'rounded-full border px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-wider transition-colors',
                    active
                      ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                      : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <input
            id="member-photo-vertical-position"
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label="Ajuster l'alignement vertical de la photo"
            value={percent}
            onChange={(e) => onChange({ photoPosition: formatVerticalPosition(Number(e.target.value)) })}
            className="w-full cursor-pointer accent-brand"
          />
        </div>
      )}
    </div>
  );
}
