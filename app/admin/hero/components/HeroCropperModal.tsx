'use client';

import React from 'react';
import Cropper from 'react-easy-crop';
import {
  ArrowPathIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { UploadProgress } from '@/app/components/ui/UploadProgress';

interface HeroCropperModalProps {
  cropImageSrc: string;
  crop: { x: number; y: number };
  zoom: number;
  isProcessingCrop: boolean;
  isUploading: boolean;
  progress: number | null;
  onCropChange: (crop: { x: number; y: number }) => void;
  onZoomChange: (zoom: number) => void;
  onCropComplete: (
    croppedArea: unknown,
    pixelCrop: { x: number; y: number; width: number; height: number }
  ) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export default function HeroCropperModal({
  cropImageSrc,
  crop,
  zoom,
  isProcessingCrop,
  isUploading,
  progress,
  onCropChange,
  onZoomChange,
  onCropComplete,
  onClose,
  onConfirm,
}: HeroCropperModalProps): React.ReactElement {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 sm:p-6"
    >
      <div className="bg-ink border border-night-line rounded-xl overflow-hidden w-full max-w-4xl shadow-2xl animate-in zoom-in-95 flex flex-col max-h-[90vh]">
        <div className="p-4 sm:p-5 border-b border-night-line flex items-center justify-between bg-night">
          <div className="flex items-center gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                Ajuster le cadrage de la photo
              </h3>
              <p className="text-xs text-snow-3">
                Format panoramique bannière (21:9) · Déplacez et zoomez pour placer le sujet
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessingCrop}
            className="rounded-md p-1.5 text-ink-3 hover:text-white hover:bg-white/10 transition-colors dark:text-snow-3"
            title="Fermer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="relative h-[340px] sm:h-[420px] w-full bg-night">
          <Cropper
            image={cropImageSrc}
            crop={crop}
            zoom={zoom}
            aspect={21 / 9}
            onCropChange={onCropChange}
            onCropComplete={onCropComplete}
            onZoomChange={onZoomChange}
          />
        </div>

        <div className="p-4 sm:p-5 bg-night-2 border-t border-night-line space-y-4">
          <div className="flex items-center gap-4">
            <span className="text-xs font-bold uppercase tracking-wider text-snow-3 shrink-0">
              Niveau de Zoom :
            </span>
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(1, zoom - 0.1))}
              className="p-1 rounded text-snow-3 hover:text-white hover:bg-white/10 transition-colors"
              title="Zoom arrière"
            >
              <MagnifyingGlassMinusIcon className="h-4 w-4" />
            </button>
            <input
              id="hero-cropper-zoom"
              type="range"
              min={1}
              max={3}
              step={0.05}
              aria-label="Niveau de zoom du recadrage photo"
              value={zoom}
              onChange={(e) => onZoomChange(Number(e.target.value))}
              className="w-full accent-brand cursor-pointer"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(3, zoom + 0.1))}
              className="p-1 rounded text-snow-3 hover:text-white hover:bg-white/10 transition-colors"
              title="Zoom avant"
            >
              <MagnifyingGlassPlusIcon className="h-4 w-4" />
            </button>
            <span className="text-xs font-narrow tabular-nums text-white shrink-0 w-12 text-right">
              {zoom.toFixed(1)}x
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-night-line">
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Astuce : Vous pouvez également glisser directement l&apos;image à la souris ou au
              doigt.
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isProcessingCrop}
                className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-snow-3 hover:text-white hover:bg-white/5 rounded-md transition-colors min-h-[40px]"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={onConfirm}
                disabled={isProcessingCrop}
                className="inline-flex items-center gap-2 px-6 py-2 bg-brand hover:bg-brand-strong text-white text-xs font-bold uppercase tracking-wider rounded-md transition-colors disabled:opacity-50 min-h-[40px]"
              >
                {isProcessingCrop && (
                  <ArrowPathIcon className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                )}
                <span>{isProcessingCrop ? 'Envoi...' : 'Valider ce cadrage & Importer'}</span>
              </button>
            </div>
            {isProcessingCrop && (
              <UploadProgress
                value={isUploading ? progress : null}
                label={
                  !isUploading
                    ? 'Préparation de la photo…'
                    : progress === null
                      ? 'Traitement de la photo…'
                      : 'Téléversement de la photo…'
                }
                className="dark"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
