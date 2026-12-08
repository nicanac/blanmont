'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { PhotoAlbum } from '../types';
import Counter from '../components/reactbits/Counter';
import { PHOTO_WIDTH, galleryHref, photoSrc, videoSrc } from './photo';

/** Seconds a photo stays on screen during the slideshow. */
export const SLIDESHOW_SECONDS = 5;
const ZOOM = 2.5;
const SWIPE_DISTANCE = 60;

interface LightboxProps {
  album: PhotoAlbum;
  images: string[];
  index: number;
  playing: boolean;
  /** Aspect ratios (width / height) already measured by the contact sheet, by image address. */
  ratios: Map<string, number>;
  /** The addresses of `images` that are videos: the viewer plays them in place of a still. */
  videos?: ReadonlySet<string>;
  onIndexChange: (index: number) => void;
  onPlayingChange: (playing: boolean) => void;
  /** The close button: the gallery carries the photo back to its print, then unmounts the viewer. */
  onRequestClose: () => void;
  /** The dialog was closed by the browser (Esc, back gesture). */
  onClose: () => void;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

interface Drag {
  id: number;
  type: string;
  x: number;
  y: number;
  time: number;
  from: View;
  moved: boolean;
}

const REST: View = { scale: 1, x: 0, y: 0 };

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

/**
 * « Visionneuse nocturne »: the full-screen viewer of an album, a native modal <dialog> (the browser
 * gives focus containment, the inert page, Esc and the back gesture). Photos come in full size from
 * Google Photos over the print already loaded by the contact sheet; arrows, keys, a swipe or the film
 * strip move through them; a double click or a double tap zooms in and a drag then pans; the
 * slideshow runs on a timer the reader starts and pauses. A video of the album is played by the
 * browser's own player (no zoom, no drag on it); the slideshow stops on it.
 */
export default function Lightbox({
  album,
  images,
  index,
  playing,
  ratios,
  videos,
  onIndexChange,
  onPlayingChange,
  onRequestClose,
  onClose,
}: LightboxProps): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const view = useRef<View>(REST);
  const alive = useRef(true);
  // Zoom belongs to one photo: stepping to another one shows it whole again.
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null);
  const [direction, setDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set());
  const [measured, setMeasured] = useState<Record<number, number>>({});
  const [copied, setCopied] = useState(false);
  // Videos Google Photos would not serve to this browser, by index: the stage then says so.
  const [failed, setFailed] = useState<Set<number>>(() => new Set());

  const count = images.length;
  const zoomed = zoomedIndex === index;
  const setZoomed = (on: boolean): void => setZoomedIndex(on ? index : null);
  const src = images[index];
  const isVideo = videos?.has(src) ?? false;
  const videoFailed = isVideo && failed.has(index);
  const ratio = measured[index] ?? ratios.get(src) ?? 4 / 3;

  // Open as a modal on mount; closing before unmount hands focus back to the print that opened it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    alive.current = true;
    if (!dialog) return undefined;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return () => {
      // The close event of an unmounted viewer must not reach the gallery.
      alive.current = false;
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
    };
  }, []);

  const paint = useCallback((next: View, animate: boolean): void => {
    view.current = next;
    const el = surfaceRef.current;
    if (!el) return;
    el.style.transition = animate && !reducedMotion() ? 'transform 320ms var(--ease-plot)' : 'none';
    el.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
  }, []);

  const go = useCallback(
    (step: number): void => {
      if (count < 2) return;
      setDirection(step > 0 ? 'next' : 'prev');
      onIndexChange((index + step + count) % count);
    },
    [count, index, onIndexChange]
  );

  const jump = (target: number): void => {
    if (target === index) return;
    setDirection(target > index ? 'next' : 'prev');
    onIndexChange(target);
  };

  // A new photo starts unzoomed and centred.
  useLayoutEffect(() => {
    paint(REST, false);
  }, [index, paint]);

  // Fetch the neighbours in full size so the next step is instant.
  useEffect(() => {
    if (count < 2) return;
    [index + 1, index - 1].forEach((i) => {
      const img = new window.Image();
      img.src = photoSrc(images[(i + count) % count], PHOTO_WIDTH.full);
    });
  }, [index, images, count]);

  // Keep the current frame of the film strip in view.
  useEffect(() => {
    const frame = stripRef.current?.querySelector<HTMLElement>(`[data-strip-index="${index}"]`);
    frame?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [index]);

  // The slideshow does not talk over a video: it stops when one comes up, the reader plays it.
  useEffect(() => {
    if (isVideo && playing) onPlayingChange(false);
  }, [isVideo, playing, onPlayingChange]);

  // Slideshow: one step every few seconds, paused while the tab is hidden.
  useEffect(() => {
    if (!playing || count < 2) return undefined;
    let timer = window.setTimeout(() => go(1), SLIDESHOW_SECONDS * 1000);
    const onVisibility = (): void => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => go(1), SLIDESHOW_SECONDS * 1000);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing, index, count, go]);

  const zoomAt = (clientX: number, clientY: number): void => {
    const el = surfaceRef.current?.parentElement;
    if (!el || isVideo) return;
    if (view.current.scale > 1) {
      paint(REST, true);
      setZoomed(false);
      return;
    }
    const rect = el.getBoundingClientRect();
    const px = clientX - (rect.left + rect.width / 2);
    const py = clientY - (rect.top + rect.height / 2);
    paint(clampView({ scale: ZOOM, x: -px * (ZOOM - 1), y: -py * (ZOOM - 1) }, rect), true);
    setZoomed(true);
    onPlayingChange(false);
  };

  const toggleZoom = (): void => {
    const rect = surfaceRef.current?.parentElement?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Pointer capture would swallow the clicks of the video's own controls.
    if ((e.target as HTMLElement).closest('button, a, video')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, time: performance.now(), from: view.current, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const rect = surfaceRef.current?.parentElement?.getBoundingClientRect();
    if (d.from.scale > 1 && rect) {
      paint(clampView({ scale: d.from.scale, x: d.from.x + dx, y: d.from.y + dy }, rect), false);
    } else if (count > 1) {
      // The photo follows the finger, with resistance, before it is let go.
      paint({ scale: 1, x: dx * 0.9, y: 0 }, false);
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      // Double tap on touch screens (mouse double clicks go through onDoubleClick).
      if (d.type !== 'mouse') {
        const now = performance.now();
        const last = lastTap.current;
        if (last && now - last.time < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
          lastTap.current = null;
          zoomAt(e.clientX, e.clientY);
        } else {
          lastTap.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
      return;
    }
    if (d.from.scale > 1) return;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - d.time);
    if (Math.abs(dx) > SWIPE_DISTANCE || (Math.abs(dx) > 20 && speed > 0.5)) {
      onPlayingChange(false);
      go(dx < 0 ? 1 : -1);
    } else {
      paint(REST, true);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>): void => {
    const onControl = (e.target as HTMLElement).closest('button, a, input, select, video');
    // A focused video keeps its arrows (seek) and Home / End: the buttons and the strip step through the album.
    const onVideo = (e.target as HTMLElement).closest('video') !== null;
    if (onVideo && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      jump(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      jump(count - 1);
    } else if (e.key === ' ' && !onControl) {
      e.preventDefault();
      onPlayingChange(!playing);
    } else if ((e.key === '+' || e.key === '=' || e.key === '-') && !onControl) {
      if ((e.key === '-') === zoomed) toggleZoom();
    }
  };

  const share = async (): Promise<void> => {
    const url = new URL(galleryHref(album.id, index), window.location.origin).toString();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: album.title, text: `${album.title} · ${isVideo ? 'vidéo' : 'photo'} ${index + 1}`, url });
      } catch {
        /* the reader closed the share sheet */
      }
      return;
    }
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard access: nothing to report */
    }
  };

  const markLoaded = (i: number): void =>
    setLoaded((previous) => (previous.has(i) ? previous : new Set(previous).add(i)));

  const measure = (i: number, img: HTMLImageElement | HTMLVideoElement): void => {
    const width = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
    const height = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
    if (!width || !height) return;
    const r = width / height;
    setMeasured((previous) => (previous[i] === r ? previous : { ...previous, [i]: r }));
  };

  const controlClass =
    'inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-night-line bg-night-3 px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-snow transition-colors hover:bg-night-line active:translate-y-px';

  return (
    <dialog
      ref={dialogRef}
      aria-label="Visionneuse plein écran"
      onClose={() => alive.current && onClose()}
      onKeyDown={onKeyDown}
      className="gallery-dialog m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-night p-0 text-snow backdrop:bg-black"
    >
      <div className="flex h-full flex-col select-none">
        {/* Header: what is shown, and the controls */}
        <div className="z-10 flex items-center justify-between gap-3 border-b border-night-line bg-night-2 px-3 py-2.5 sm:px-6">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate font-semiwide text-sm font-bold uppercase tracking-tight text-snow">{album.title}</p>
            <p className="flex items-baseline gap-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-snow-3">
              <span aria-hidden="true" className="inline-flex items-baseline gap-1 text-snow">
                <Counter value={index + 1} locale="fr-BE" minDigits={2} fontSize="1em" fontWeight="inherit" intro={false} />
                <span className="text-snow-3">/</span>
                <span className="tabular-nums text-snow-3">{String(count).padStart(2, '0')}</span>
              </span>
              {isVideo && (
                <span className="ml-1.5 rounded-sm border border-night-line px-1.5 py-px text-snow">Vidéo</span>
              )}
              <span className="sr-only" aria-live={playing ? 'off' : 'polite'}>
                {isVideo ? 'Vidéo' : 'Photo'} {index + 1} sur {count}
              </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {count > 1 && (
              <button
                type="button"
                onClick={() => onPlayingChange(!playing)}
                className={`${controlClass} ${playing ? 'border-brand text-brand-soft' : ''}`}
              >
                {playing ? <PauseIcon className="size-5" aria-hidden="true" /> : <PlayIcon className="size-5" aria-hidden="true" />}
                <span className="sr-only sm:not-sr-only">{playing ? 'Pause' : 'Diaporama'}</span>
              </button>
            )}
            {!isVideo && (
              <button
                type="button"
                onClick={toggleZoom}
                aria-label={zoomed ? 'Dézoomer' : 'Zoomer'}
                className={`${controlClass} hidden sm:inline-flex`}
              >
                {zoomed ? (
                  <MagnifyingGlassMinusIcon className="size-5" aria-hidden="true" />
                ) : (
                  <MagnifyingGlassPlusIcon className="size-5" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={share}
              aria-label={copied ? 'Lien copié' : isVideo ? 'Partager cette vidéo' : 'Partager cette photo'}
              className={controlClass}
            >
              {copied ? <CheckIcon className="size-5 text-vert-vif" aria-hidden="true" /> : <ShareIcon className="size-5" aria-hidden="true" />}
            </button>
            {album.externalAlbumUrl && (
              <a href={album.externalAlbumUrl} target="_blank" rel="noopener noreferrer" className={`${controlClass} px-3`}>
                <span className="hidden md:inline">Google Photos</span>
                <ArrowTopRightOnSquareIcon className="size-4" aria-hidden="true" />
              </a>
            )}
            <button type="button" onClick={onRequestClose} aria-label="Fermer la visionneuse" className={controlClass}>
              <XMarkIcon className="size-6" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Stage */}
        <div
          className={`relative flex-1 touch-none overflow-hidden ${isVideo ? '' : zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={(e) => zoomAt(e.clientX, e.clientY)}
        >
          {playing && count > 1 && (
            <div aria-hidden="true" className="absolute inset-x-0 top-0 z-20 h-0.5 bg-night-line">
              <div key={index} className="viewer-progress h-full origin-left bg-brand-vif" />
            </div>
          )}

          <div key={index} className={`absolute inset-3 grid place-items-center [container-type:size] sm:inset-x-20 sm:inset-y-8 viewer-enter-${direction}`}>
            <div
              data-viewer-photo=""
              className="relative aspect-(--ratio) w-[min(100cqw,calc(100cqh*var(--ratio)))] overflow-hidden"
              style={{ '--ratio': ratio } as React.CSSProperties}
            >
              <div ref={surfaceRef} className="absolute inset-0 will-change-transform">
                {/* The print of the contact sheet is already loaded: it holds the place until the full size arrives */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc(src, PHOTO_WIDTH.thumb)}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  onLoad={(e) => measure(index, e.currentTarget)}
                  className="absolute inset-0 size-full object-contain"
                />
                {isVideo ? (
                  !videoFailed && (
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      aria-label={`${album.title} - Vidéo ${index + 1}`}
                      onLoadedMetadata={(e) => {
                        measure(index, e.currentTarget);
                        markLoaded(index);
                      }}
                      className={`absolute inset-0 size-full bg-night object-contain transition-opacity duration-300 ${
                        loaded.has(index) ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      {/* 720p first, 360p when Google serves no HD copy; #t shows the first frame before play (Safari) */}
                      <source src={`${videoSrc(src, 'hd')}#t=0.001`} type="video/mp4" />
                      <source
                        src={`${videoSrc(src, 'sd')}#t=0.001`}
                        type="video/mp4"
                        onError={() => setFailed((previous) => new Set(previous).add(index))}
                      />
                    </video>
                  )
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoSrc(src, PHOTO_WIDTH.full)}
                    alt={`${album.title} - Photo ${index + 1}`}
                    draggable={false}
                    decoding="async"
                    fetchPriority="high"
                    onLoad={(e) => {
                      measure(index, e.currentTarget);
                      markLoaded(index);
                    }}
                    className={`absolute inset-0 size-full object-contain transition-opacity duration-300 ${
                      loaded.has(index) ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                )}
              </div>
            </div>
          </div>

          {videoFailed ? (
            <p role="status" className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-md rounded-sm border border-night-line bg-night-2 px-3 py-2 text-center font-narrow text-xs font-bold uppercase tracking-[0.06em] text-snow">
              Cette vidéo ne se lit pas ici.
              {album.externalAlbumUrl && (
                <>
                  {' '}
                  <a href={album.externalAlbumUrl} target="_blank" rel="noopener noreferrer" className="text-brand-soft underline underline-offset-2">
                    Ouvrir dans Google Photos
                  </a>
                </>
              )}
            </p>
          ) : (
            !loaded.has(index) && (
              <p role="status" className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-sm bg-night-2/90 px-2 py-1 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-snow-3">
                {isVideo ? 'Chargement de la vidéo…' : 'Développement de la photo…'}
              </p>
            )
          )}

          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  onPlayingChange(false);
                  go(-1);
                }}
                aria-label="Photo précédente"
                className="absolute left-2 top-1/2 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm border border-night-line bg-night-2/90 p-3 text-white transition-colors hover:bg-night-3 sm:left-5"
              >
                <ChevronLeftIcon className="size-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onPlayingChange(false);
                  go(1);
                }}
                aria-label="Photo suivante"
                className="absolute right-2 top-1/2 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm border border-night-line bg-night-2/90 p-3 text-white transition-colors hover:bg-night-3 sm:right-5"
              >
                <ChevronRightIcon className="size-6" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {/* Film strip */}
        {count > 1 && (
          <div className="z-10 flex justify-center border-t border-night-line bg-night-2 px-2 py-2.5">
            <div ref={stripRef} className="flex max-w-5xl items-center gap-1.5 overflow-x-auto px-2 py-1 scrollbar-none">
              {images.map((img, i) => (
                <button
                  key={img + i}
                  type="button"
                  data-strip-index={i}
                  onClick={() => {
                    onPlayingChange(false);
                    jump(i);
                  }}
                  aria-label={`Aller ${videos?.has(img) ? 'à la vidéo' : 'à la photo'} ${i + 1}`}
                  aria-current={i === index ? 'true' : undefined}
                  className={`relative h-10 w-14 shrink-0 cursor-pointer overflow-hidden rounded-sm transition-[opacity,outline-color] duration-200 sm:h-12 sm:w-16 ${
                    i === index
                      ? 'opacity-100 outline-2 outline-offset-1 outline-brand'
                      : 'opacity-45 outline-1 outline-night-line hover:opacity-85'
                  } outline-solid`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoSrc(img, PHOTO_WIDTH.strip)}
                    alt={`Miniature ${i + 1}`}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

/** Keeps a zoomed photo covering its frame: it can be panned up to its own edges, no further. */
function clampView(next: View, frame: DOMRect): View {
  const maxX = (frame.width * (next.scale - 1)) / 2;
  const maxY = (frame.height * (next.scale - 1)) / 2;
  return {
    scale: next.scale,
    x: Math.max(-maxX, Math.min(maxX, next.x)),
    y: Math.max(-maxY, Math.min(maxY, next.y)),
  };
}
