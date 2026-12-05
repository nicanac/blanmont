'use client';

import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowTopRightOnSquareIcon,
  CalendarDaysIcon,
  CheckIcon,
  LinkIcon,
  LockClosedIcon,
  PlayIcon,
  Squares2X2Icon,
  ViewColumnsIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { PhotoAlbum } from '../types';
import BounceCards from '../components/reactbits/BounceCards';
import { loginUrlFor } from '../lib/auth/safe-redirect';
import { PHOTO_WIDTH, albumImages, canSeeAlbum, galleryHref, photoSrc } from './photo';

/** Photos laid on the sheet at once; the next batch comes as the reader scrolls (albums hold up to ~200). */
export const PHOTO_BATCH = 40;
const VIEW_KEY = 'blanmont:galerie:view';

export type SheetView = 'mosaic' | 'contact';

interface AlbumDialogProps {
  album: PhotoAlbum;
  isAuthed: boolean;
  /** Aspect ratios measured as prints load, shared with the viewer. */
  ratios: Map<string, number>;
  /** After the viewer closes: the photo to bring back into view (and to land on). */
  revealIndex: number | null;
  /** Opens the viewer on `index`; `from` is the print the photo grows out of. */
  onOpenPhoto: (index: number, from: HTMLElement | null, playing?: boolean) => void;
  /** The close buttons: the gallery carries the cover back to its card, then unmounts the dialog. */
  onRequestClose: () => void;
  /** The dialog was closed by the browser (Esc, back gesture, a click outside). */
  onClose: () => void;
}

/**
 * The album sheet, a native modal <dialog>: its cover, a fan of prints to pick from, then every photo,
 * as a mosaic that keeps each photo's own shape or as a contact sheet of numbered frames. Each print
 * develops from grey to colour as it arrives. A locked album says why and how to get in.
 */
export default function AlbumDialog({
  album,
  isAuthed,
  ratios,
  revealIndex,
  onOpenPhoto,
  onRequestClose,
  onClose,
}: AlbumDialogProps): React.ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // The sheet scrolls as one: cover, title and photos; the tools stay pinned at its top.
  const scrollRef = useRef<HTMLDivElement>(null);
  const fanRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const accessible = canSeeAlbum(album, isAuthed);
  const images = albumImages(album);
  const [batched, setShown] = useState(PHOTO_BATCH);
  // Back from the viewer, the photo last seen is always laid, whatever the batch.
  const shown = Math.min(
    images.length,
    Math.max(batched, revealIndex !== null && revealIndex >= 0 ? Math.ceil((revealIndex + 1) / PHOTO_BATCH) * PHOTO_BATCH : 0)
  );
  const savedView = useSyncExternalStore(subscribeStorage, readSavedView, () => 'mosaic' as SheetView);
  const [chosenView, setView] = useState<SheetView | null>(null);
  const view = chosenView ?? savedView;
  const [copied, setCopied] = useState(false);
  const columns = useColumns();

  // Open as a modal on mount; closing before unmount hands focus back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    alive.current = true;
    if (!dialog) return undefined;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return () => {
      alive.current = false;
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
    };
  }, []);

  const chooseView = (next: SheetView): void => {
    setView(next);
    try {
      window.localStorage?.setItem(VIEW_KEY, next);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  };

  // Light dismiss where `closedby` is not supported (Safari): a press and a release outside the box close it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) return undefined;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const down = (e: PointerEvent): void => {
      pressedOutside = outside(e);
    };
    const up = (e: PointerEvent): void => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', down);
    dialog.addEventListener('pointerup', up);
    return () => {
      dialog.removeEventListener('pointerdown', down);
      dialog.removeEventListener('pointerup', up);
    };
  }, []);

  // Lay the next batch of photos as the end of the sheet comes near.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown(Math.min(shown + PHOTO_BATCH, images.length));
      },
      { root: scrollRef.current, rootMargin: '0px 0px 900px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [images.length, shown]);

  // Back from the viewer: bring the last photo seen into view (the print it shrinks back to).
  useLayoutEffect(() => {
    if (revealIndex === null || revealIndex < 0) return;
    const tile = bodyRef.current?.querySelector<HTMLElement>(`[data-photo-index="${revealIndex}"]`);
    tile?.scrollIntoView?.({ block: 'nearest' });
  }, [revealIndex]);

  const handleClose = (): void => {
    if (alive.current) onClose();
  };

  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(new URL(galleryHref(album.id), window.location.origin).toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard access */
    }
  };

  const openFromFan = (i: number): void => {
    const print = fanRef.current?.querySelectorAll<HTMLElement>('[role="button"]')[i] ?? null;
    onOpenPhoto(i, print);
  };

  const laid = images.slice(0, shown);
  const fan = images.slice(0, 5);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      // closedby is not in React's types yet; the pointer fallback above covers Safari.
      {...({ closedby: 'any' } as Record<string, string>)}
      className="gallery-dialog m-auto h-dvh max-h-dvh w-screen max-w-none overflow-hidden bg-paper p-0 text-ink backdrop:bg-black/80 sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:w-[min(76rem,calc(100vw-3rem))] sm:rounded-md sm:border-2 sm:border-ink dark:bg-night-2 dark:text-snow sm:dark:border-snow-3"
    >
      <div className="flex h-dvh max-h-dvh flex-col sm:h-auto sm:max-h-[calc(100dvh-3rem)]">
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* Cover band */}
        <div data-gallery-hero="" className="relative h-28 shrink-0 overflow-hidden bg-night-3 sm:h-44">
          <Image
            src={photoSrc(album.coverUrl, PHOTO_WIDTH.hero)}
            alt=""
            fill
            unoptimized
            priority
            sizes="(max-width: 1216px) 100vw, 76rem"
            className="object-cover"
          />
          <button
            type="button"
            onClick={onRequestClose}
            aria-label="Fermer l'album"
            className="absolute right-3 top-3 z-10 flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-sm border border-night-line bg-ink/85 p-2.5 text-white transition-colors hover:bg-ink active:translate-y-px"
          >
            <XMarkIcon className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Header: what the album is, and a fan of its first prints */}
        <div className="flex items-center justify-between gap-6 border-b border-line bg-white px-4 py-3 sm:px-6 sm:py-5 dark:border-night-line dark:bg-night-3">
          <div className="min-w-0 max-w-3xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm border border-brand/20 bg-brand/10 px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand dark:text-brand-soft">
                Saison {album.year}
              </span>
              <span className="flex items-center gap-1.5 rounded-sm border border-line bg-paper-2 px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-2 dark:border-night-line dark:bg-night-line dark:text-snow-2">
                <CalendarDaysIcon className="size-3.5 text-brand-vif" aria-hidden="true" />
                {album.category}
              </span>
              <span className="font-narrow text-xs font-bold text-ink-3 tabular-nums dark:text-snow-3">
                · {images.length} clichés
              </span>
            </div>
            <h2
              id={titleId}
              className="font-semiwide text-lg font-extrabold uppercase leading-tight tracking-tight text-ink sm:text-2xl dark:text-snow"
            >
              {album.title}
            </h2>
            {album.description && (
              <p className="line-clamp-2 text-xs leading-relaxed text-ink-2 sm:line-clamp-3 sm:text-sm dark:text-snow-2">{album.description}</p>
            )}
          </div>

          {accessible && fan.length >= 3 && (
            <div ref={fanRef} className="hidden shrink-0 md:block" aria-label="Premières photos de l'album" role="group">
              <BounceCards
                images={fan.map((src, i) => ({ src: photoSrc(src, PHOTO_WIDTH.print), label: `Ouvrir la photo ${i + 1}` }))}
                containerWidth={300}
                containerHeight={140}
                cardSize={104}
                spread={46}
                rotation={7}
                pushDistance={34}
                hoverScale={1.12}
                borderWidth={4}
                radius={2}
                animationDelay={0.25}
                animationStagger={0.07}
                bounciness={0.45}
                onCardClick={openFromFan}
              />
            </div>
          )}
        </div>

        {/* Sheet tools */}
        {accessible && images.length > 0 && (
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-paper-2 px-3 py-2 sm:px-6 sm:py-2.5 dark:border-night-line dark:bg-night-2">
            <p className="hidden font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-3 sm:block dark:text-snow-3">
              Cliquez sur une photo pour l&apos;agrandir en plein écran :
            </p>
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
              <div role="group" aria-label="Disposition des photos" className="flex rounded-sm border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-3">
                {(
                  [
                    { id: 'mosaic', label: 'Mosaïque', Icon: ViewColumnsIcon },
                    { id: 'contact', label: 'Planche contact', Icon: Squares2X2Icon },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={view === id}
                    onClick={() => chooseView(id)}
                    className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xs px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] transition-colors ${
                      view === id
                        ? 'bg-ink text-white dark:bg-snow dark:text-ink'
                        : 'text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">{label}</span>
                  </button>
                ))}
              </div>
              {images.length > 1 && (
                <button
                  type="button"
                  onClick={() => onOpenPhoto(0, bodyRef.current?.querySelector<HTMLElement>('[data-photo-index="0"]') ?? null, true)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-sm bg-brand px-3.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
                >
                  <PlayIcon className="size-4" aria-hidden="true" />
                  <span>Diaporama</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Body */}
        <div ref={bodyRef} className="p-2 sm:p-6">
          {!accessible ? (
            <div className="my-2 space-y-4 rounded-sm border border-line bg-white p-8 text-center sm:p-12 dark:border-night-line dark:bg-night-3">
              <div className="mx-auto flex size-12 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
                <LockClosedIcon className="size-6 text-brand-vif" aria-hidden="true" />
              </div>
              <div className="mx-auto max-w-md space-y-1.5">
                <h3 className="font-semiwide text-lg font-extrabold uppercase text-ink dark:text-snow">
                  Album réservé aux membres connectés
                </h3>
                <p className="text-xs leading-relaxed text-ink-2 sm:text-sm dark:text-snow-2">
                  Les photographies et souvenirs de cette sortie sont réservés aux cyclistes adhérents du CC Saint-Martin
                  Blanmont. Connectez-vous avec votre compte membre pour accéder aux clichés.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href={loginUrlFor(`/galerie?album=${album.id}`)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong"
                >
                  <LockClosedIcon className="size-4" aria-hidden="true" />
                  <span>Se connecter pour voir les photos</span>
                </Link>
              </div>
            </div>
          ) : images.length === 0 ? (
            <div className="py-12 text-center font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">
              Aucune photo supplémentaire dans cet album.
            </div>
          ) : view === 'mosaic' ? (
            <div className="flex items-start gap-2 sm:gap-3">
              {Array.from({ length: columns }, (_, c) => (
                <div key={c} className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
                  {laid.map((src, i) =>
                    i % columns === c ? (
                      <PhotoTile key={src + i} src={src} index={i} title={album.title} mode="mosaic" ratios={ratios} onOpen={onOpenPhoto} />
                    ) : null
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5">
              {laid.map((src, i) => (
                <PhotoTile key={src + i} src={src} index={i} title={album.title} mode="contact" ratios={ratios} onOpen={onOpenPhoto} />
              ))}
            </div>
          )}

          {accessible && shown < images.length && (
            <div ref={sentinelRef} className="pt-6 text-center">
              <button
                type="button"
                onClick={() => setShown(Math.min(shown + PHOTO_BATCH, images.length))}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-sm border border-line bg-white px-5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-ink transition-colors hover:border-ink dark:border-night-line dark:bg-night-3 dark:text-snow dark:hover:border-snow"
              >
                Afficher les clichés suivants ({images.length - shown} restants)
              </button>
            </div>
          )}
        </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-paper-2 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3 sm:px-5 dark:border-night-line dark:bg-night-3">
          <span className="hidden font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-3 sm:inline dark:text-snow-3">
            Archives officielles du CC Saint-Martin Blanmont
          </span>

          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onRequestClose}
              className="mr-auto inline-flex min-h-[44px] cursor-pointer items-center justify-center px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-2 hover:text-ink sm:mr-0 dark:text-snow-3 dark:hover:text-white"
            >
              Fermer
            </button>
            {accessible && (
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-line bg-white px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink transition-colors hover:border-ink active:translate-y-px dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3"
              >
                {copied ? <CheckIcon className="size-4 text-vert" aria-hidden="true" /> : <LinkIcon className="size-4" aria-hidden="true" />}
                <span aria-live="polite" className="max-sm:sr-only">{copied ? 'Lien copié' : 'Copier le lien'}</span>
              </button>
            )}
            {accessible && album.externalAlbumUrl ? (
              <a
                href={album.externalAlbumUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-brand px-4 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white shadow-2xs transition-colors hover:bg-brand-strong sm:px-5"
              >
                <span aria-hidden="true" className="sm:hidden">Google Photos</span>
                <span className="max-sm:sr-only">Ouvrir sur Google Photos HD</span>
                <ArrowTopRightOnSquareIcon className="size-4" aria-hidden="true" />
              </a>
            ) : !accessible ? (
              <Link
                href={loginUrlFor(`/galerie?album=${album.id}`)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white shadow-2xs transition-colors hover:bg-brand-strong"
              >
                <LockClosedIcon className="size-4" aria-hidden="true" />
                <span>Se connecter</span>
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </dialog>
  );
}

interface PhotoTileProps {
  src: string;
  index: number;
  title: string;
  mode: SheetView;
  ratios: Map<string, number>;
  onOpen: AlbumDialogProps['onOpenPhoto'];
}

/** One print of the sheet. It develops from grey to colour once it has arrived. */
function PhotoTile({ src, index, title, mode, ratios, onOpen }: PhotoTileProps): React.ReactElement {
  const [loaded, setLoaded] = useState(false);
  const [ratio, setRatio] = useState<number | undefined>(() => ratios.get(src));

  const arrived = (img: HTMLImageElement): void => {
    if (img.naturalWidth && img.naturalHeight) {
      const r = img.naturalWidth / img.naturalHeight;
      ratios.set(src, r);
      setRatio(r);
    }
    setLoaded(true);
  };

  return (
    <button
      type="button"
      data-photo-index={index}
      onClick={(e) => onOpen(index, e.currentTarget)}
      aria-label={`Agrandir la photo ${index + 1}`}
      data-loaded={loaded ? '' : undefined}
      className={`group relative block w-full scroll-mt-16 scroll-mb-4 cursor-zoom-in overflow-hidden rounded-sm border border-line bg-paper-2 transition-colors hover:border-brand focus-visible:border-brand dark:border-night-line dark:bg-night-3 ${
        mode === 'contact' ? 'aspect-4/3' : 'aspect-(--ratio)'
      }`}
      style={mode === 'mosaic' ? ({ '--ratio': ratio ?? 4 / 3 } as React.CSSProperties) : undefined}
    >
      <Image
        src={photoSrc(src, PHOTO_WIDTH.thumb)}
        alt={`${title} - Photo ${index + 1}`}
        fill
        unoptimized
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        onLoad={(e) => arrived(e.currentTarget)}
        ref={(img) => {
          // A print already in the cache may have arrived before React listened for it.
          if (img?.complete && img.naturalWidth && !loaded) arrived(img);
        }}
        className="photo-develop object-cover transition-transform duration-500 ease-(--ease-plot) motion-safe:group-hover:scale-[1.035]"
      />
      {mode === 'contact' && (
        <span className="absolute bottom-1.5 left-1.5 rounded-xs bg-ink/85 px-1.5 py-0.5 font-narrow text-micro font-bold text-white tabular-nums">
          n° {String(index + 1).padStart(2, '0')}
        </span>
      )}
      <span className="absolute right-1.5 top-1.5 rounded-xs bg-ink/90 px-1.5 py-0.5 font-narrow text-micro font-bold text-white tabular-nums opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        #{index + 1}
      </span>
    </button>
  );
}

/** Mosaic columns for the dialog width: two on phones, three on tablets, four on desktops. */
function useColumns(): number {
  const [columns, setColumns] = useState(2);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const wide = window.matchMedia('(min-width: 1024px)');
    const mid = window.matchMedia('(min-width: 640px)');
    const update = (): void => setColumns(wide.matches ? 4 : mid.matches ? 3 : 2);
    update();
    wide.addEventListener?.('change', update);
    mid.addEventListener?.('change', update);
    return () => {
      wide.removeEventListener?.('change', update);
      mid.removeEventListener?.('change', update);
    };
  }, []);
  return columns;
}

/** The layout the reader chose last time, kept in this browser. */
function readSavedView(): SheetView {
  try {
    const saved = window.localStorage?.getItem(VIEW_KEY);
    return saved === 'contact' ? 'contact' : 'mosaic';
  } catch {
    return 'mosaic';
  }
}

/** Follows a choice made in another tab. */
function subscribeStorage(onChange: () => void): () => void {
  const listener = (e: StorageEvent): void => {
    if (e.key === VIEW_KEY) onChange();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
