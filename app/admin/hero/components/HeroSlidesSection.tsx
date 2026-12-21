'use client';

import React, { type RefObject } from 'react';
import Image from 'next/image';
import {
  AdjustmentsHorizontalIcon,
  ArrowDownIcon,
  ArrowPathIcon,
  ArrowsUpDownIcon,
  ArrowUpIcon,
  ArrowUpTrayIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import type { HeroSlide } from '@/app/types';
import { parseVerticalPosition } from '@/app/lib/imagePosition';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import { UploadProgress } from '@/app/components/ui/UploadProgress';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import { adminRowActionClass } from '../../components/AdminRowActions';
import FilterChips from '../../components/FilterChips';
import { adminInputClass, adminLabelClass } from '../../components/admin-field-classes';
import { adminEyebrowClass, adminInsetClass, adminLedgerClass } from '../../components/admin-ui';

/** Quick vertical framings of a slide (object-position), shown as filter chips. */
const SLIDE_PRESETS = {
  top: { label: 'Haut · visages', position: 'center 15%' },
  center: { label: 'Centre', position: 'center center' },
  bottom: { label: 'Bas · vélos', position: 'center 85%' },
} as const;
type SlidePreset = keyof typeof SLIDE_PRESETS;

interface HeroSlidesSectionProps {
  badge: string;
  slides: HeroSlide[];
  failedThumbnails: Record<string, boolean>;
  expandedPositionIndex: number | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isUploading: boolean;
  progress: number | null;
  newSlideUrl: string;
  onBadgeChange: (value: string) => void;
  onSlideAltChange: (index: number, value: string) => void;
  onThumbnailError: (key: string | number) => void;
  onTogglePositionPanel: (index: number) => void;
  onMoveSlide: (index: number, direction: 'up' | 'down') => void;
  onRemoveSlide: (index: number) => void;
  onOpenRecrop: (index: number) => void;
  onSetSlidePosition: (index: number, position: string) => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNewSlideUrlChange: (value: string) => void;
  onAddSlideByUrl: () => void;
}

export default function HeroSlidesSection({
  badge,
  slides,
  failedThumbnails,
  expandedPositionIndex,
  fileInputRef,
  isUploading,
  progress,
  newSlideUrl,
  onBadgeChange,
  onSlideAltChange,
  onThumbnailError,
  onTogglePositionPanel,
  onMoveSlide,
  onRemoveSlide,
  onOpenRecrop,
  onSetSlidePosition,
  onFileSelect,
  onNewSlideUrlChange,
  onAddSlideByUrl,
}: HeroSlidesSectionProps): React.ReactElement {
  return (
    <AdminSection
      id="hero-slides-section"
      tone="band"
      title="Photos du slider"
      description="Alignez chaque photo (visages ou vélos) ou recadrez-la au format panoramique 21:9."
    >
      <div className="space-y-6">
        <div className="max-w-lg">
          <label htmlFor="hero-badge" className={adminLabelClass}>
            Texte du badge sur l&apos;image
          </label>
          <input
            id="hero-badge"
            type="text"
            value={badge}
            onChange={(e) => onBadgeChange(e.target.value)}
            placeholder="Peloton CC Saint-Martin · Blanmont"
            className={adminInputClass}
          />
        </div>

        <div>
          <p className={adminEyebrowClass}>Photos enregistrées ({slides.length})</p>
          <ol className={cn(adminLedgerClass, 'mt-2 border-t border-line dark:border-night-line')}>
            {slides.map((slide, index) => {
              const currentY = parseVerticalPosition(slide.position);
              const isPanelOpen = expandedPositionIndex === index;
              const panelId = `hero-slide-panel-${index}`;
              const preset: SlidePreset =
                currentY <= 25 ? 'top' : currentY >= 75 ? 'bottom' : 'center';
              const thumbKey = slide.id || index;

              return (
                <li key={thumbKey} className="py-3 text-xs">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md border border-night-line bg-ink">
                        <Image
                          src={failedThumbnails[thumbKey] ? '/images/home-hero.jpg' : slide.url}
                          alt={slide.alt || 'Slide miniature'}
                          fill
                          unoptimized={
                            failedThumbnails[thumbKey] ? false : !canOptimizeImage(slide.url)
                          }
                          referrerPolicy="no-referrer"
                          sizes="112px"
                          style={{ objectPosition: slide.position || 'center center' }}
                          onError={() => onThumbnailError(thumbKey)}
                          className="object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
                          #{index + 1} · cadrage {currentY} %
                        </p>
                        <p className="max-w-sm truncate font-narrow tabular-nums text-ink-3 sm:max-w-md dark:text-snow-3">
                          {slide.url}
                        </p>
                        <input
                          id={`hero-slide-alt-${index}`}
                          type="text"
                          aria-label={`Texte descriptif alternatif de la photo #${index + 1}`}
                          value={slide.alt || ''}
                          onChange={(e) => onSlideAltChange(index, e.target.value)}
                          placeholder="Texte descriptif (alt)…"
                          className="w-full max-w-sm rounded-md border border-line bg-paper px-2.5 py-1.5 text-xs text-ink focus:border-brand focus:outline-none dark:border-night-line dark:bg-night dark:text-snow"
                        />
                      </div>
                    </div>

                    {/* Framing, order and removal of the photo. */}
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => onTogglePositionPanel(index)}
                        aria-expanded={isPanelOpen}
                        aria-controls={panelId}
                        className={cn(
                          buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
                          isPanelOpen && 'border-ink dark:border-snow-3'
                        )}
                        title="Ajuster l'alignement et le cadrage"
                      >
                        <AdjustmentsHorizontalIcon
                          className="h-4 w-4 text-brand"
                          aria-hidden="true"
                        />
                        <span>Ajuster cadrage</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveSlide(index, 'up')}
                        disabled={index === 0}
                        className={adminRowActionClass}
                        title="Monter"
                        aria-label={`Monter la photo #${index + 1}`}
                      >
                        <ArrowUpIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveSlide(index, 'down')}
                        disabled={index === slides.length - 1}
                        className={adminRowActionClass}
                        title="Descendre"
                        aria-label={`Descendre la photo #${index + 1}`}
                      >
                        <ArrowDownIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSlide(index)}
                        className={cn(
                          adminRowActionClass,
                          'hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong'
                        )}
                        title="Supprimer cette photo"
                        aria-label={`Supprimer la photo #${index + 1}`}
                      >
                        <TrashIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Framing panel of the photo: presets, fine height, or the visual 21:9 cropper. */}
                  {isPanelOpen && (
                    <div id={panelId} className={cn(adminInsetClass, 'mt-3 space-y-4 p-4')}>
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-ink dark:text-snow">
                          <ArrowsUpDownIcon
                            className="h-3.5 w-3.5 text-brand"
                            aria-hidden="true"
                          />
                          <span>Alignement vertical dans le slider</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenRecrop(index)}
                          className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                        >
                          <PhotoIcon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                          <span>Recadrer en 21:9</span>
                        </button>
                      </div>

                      <FilterChips
                        label={`Préréglage de cadrage de la photo #${index + 1}`}
                        value={preset}
                        onChange={(next) =>
                          onSetSlidePosition(index, SLIDE_PRESETS[next].position)
                        }
                        options={(Object.keys(SLIDE_PRESETS) as SlidePreset[]).map((key) => ({
                          value: key,
                          label: SLIDE_PRESETS[key].label,
                        }))}
                      />

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`hero-slide-pos-${index}`}
                            className="font-semibold text-ink dark:text-snow"
                          >
                            Hauteur fine :{' '}
                            <strong className="tabular-nums text-brand-strong dark:text-brand-soft">
                              {currentY} %
                            </strong>
                          </label>
                          <span className="text-ink-3 dark:text-snow-3">
                            0 % = haut · 100 % = bas
                          </span>
                        </div>
                        <input
                          id={`hero-slide-pos-${index}`}
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Ajustement de la hauteur de la photo #${index + 1}`}
                          value={currentY}
                          onChange={(e) => onSetSlidePosition(index, `center ${e.target.value}%`)}
                          className="w-full cursor-pointer accent-brand"
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Add a photo: upload with the 21:9 cropper, or paste an address. */}
        <div className="grid grid-cols-1 gap-4 border-t border-line pt-5 md:grid-cols-2 dark:border-night-line">
          <div className="space-y-2">
            <p className={adminEyebrowClass}>Téléverser une photo</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={onFileSelect}
              disabled={isUploading}
              className="sr-only"
              id="hero-file-upload"
              aria-label="Choisir une image pour le hero"
            />
            <label
              htmlFor="hero-file-upload"
              className={cn(
                buttonVariants({ variant: 'admin-primary' }),
                'w-full',
                isUploading && 'pointer-events-none opacity-60'
              )}
            >
              {isUploading ? (
                <>
                  <ArrowPathIcon
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span>Téléversement en cours…</span>
                </>
              ) : (
                <>
                  <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Choisir et recadrer</span>
                </>
              )}
            </label>
            {isUploading && (
              <UploadProgress
                value={progress}
                label={progress === null ? 'Traitement de la photo…' : 'Téléversement de la photo…'}
              />
            )}
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Le recadrage 21:9 s’ouvre avant l’envoi.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="hero-new-slide-url" className={adminEyebrowClass}>
              Ajouter par adresse
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="hero-new-slide-url"
                type="text"
                placeholder="https://… ou /images/photo.jpg"
                value={newSlideUrl}
                onChange={(e) => onNewSlideUrlChange(e.target.value)}
                className={cn(adminInputClass, 'sm:flex-1')}
              />
              <button
                type="button"
                onClick={onAddSlideByUrl}
                className={cn(buttonVariants({ variant: 'admin-secondary' }), 'shrink-0')}
              >
                <PlusIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Ajouter cette URL</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </AdminSection>
  );
}
