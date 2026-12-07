'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { cn } from '@/app/utils/cn';

/**
 * The demo of one peloton signal (oil-motion, baked-video route, autonomous loop, built by
 * `motion/signal-demos/`): left, the rider's gesture; right, the group seen from above. Mounted
 * only when the member opens a signal, it plays at once and loops. Reduced motion, a browser that
 * cannot play MP4 or a failed load show the poster still (the gesture held) instead. A pause
 * button stops the loop (WCAG 2.2.2), and the loop also rests while it is off screen.
 */

const ASSET_DIR = '/motion/signal-demos';
/** CSS box (Motion Brief destination: max 480×240, 2:1). */
const CSS_WIDTH = 480;
const CSS_HEIGHT = 240;

export function signalDemoSources(
  id: string,
  theme: 'day' | 'night',
  dpr: number
): { video: string; poster: string } {
  // `hi` (960 px) from DPR 1.5 up at the full width, `lo` (640 px) otherwise.
  return {
    video: `${ASSET_DIR}/${id}-${theme}-${dpr >= 1.5 ? 'hi' : 'lo'}.mp4`,
    poster: `${ASSET_DIR}/${id}-${theme}.webp`,
  };
}

/* ── Environment, read through useSyncExternalStore so SSR and hydration agree ────────────── */

const noop = (): (() => void) => () => {};

function canPlayMp4(): boolean {
  try {
    return document.createElement('video').canPlayType('video/mp4') !== '';
  } catch {
    return false;
  }
}

function subscribeTheme(fn: () => void): () => void {
  const observer = new MutationObserver(fn);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}
const readTheme = (): 'day' | 'night' =>
  document.documentElement.classList.contains('dark') ? 'night' : 'day';

function subscribeReducedMotion(fn: () => void): () => void {
  const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  query?.addEventListener('change', fn);
  return () => query?.removeEventListener('change', fn);
}
const readReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/* ── Component ────────────────────────────────────────────────────────────────────────────── */

interface SignalDemoProps {
  /** Signal id (`data.ts`), also the asset name. */
  id: string;
  /** What the demo shows, for screen readers (the gesture and the group's reaction). */
  label: string;
  className?: string;
}

export function SignalDemo({ id, label, className }: SignalDemoProps): React.ReactElement {
  const playable = useSyncExternalStore(noop, canPlayMp4, () => false);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => 'day' as const);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );
  // Chosen once per mount: a resize never swaps the source (oil-motion runtime rule).
  const [dpr] = useState(() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const { video: src, poster } = signalDemoSources(id, theme, dpr);
  const useVideo = playable && !reducedMotion && failedSrc !== src;

  // Rest the loop while the panel is scrolled away.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Play when it should run; a refused play() (autoplay policy) leaves the poster frame.
  useEffect(() => {
    const video = videoRef.current;
    if (!useVideo || !video) return;
    if (paused || !inView) {
      video.pause();
      return;
    }
    const attempt = video.play();
    attempt?.catch(() => setPaused(true));
  }, [useVideo, paused, inView, src]);

  return (
    <figure className={cn('space-y-2', className)}>
      <div
        ref={boxRef}
        className="relative aspect-[2/1] w-full max-w-[480px] overflow-hidden rounded-sm border border-line bg-white dark:border-night-line dark:bg-night-2"
      >
        {useVideo ? (
          <video
            key={src}
            ref={videoRef}
            src={src}
            poster={poster}
            width={CSS_WIDTH}
            height={CSS_HEIGHT}
            muted
            loop
            playsInline
            preload="auto"
            aria-label={label}
            onError={() => setFailedSrc(src)}
            className="size-full object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a static asset of known size; next/image adds nothing here
          <img
            src={poster}
            alt={label}
            width={CSS_WIDTH}
            height={CSS_HEIGHT}
            className="size-full object-cover"
          />
        )}
        {useVideo && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Lire l’animation' : 'Mettre l’animation en pause'}
            className="absolute right-2 bottom-2 flex size-9 items-center justify-center rounded-sm border border-line bg-white/90 text-ink transition-colors hover:border-ink dark:border-night-line dark:bg-night-2/90 dark:text-snow dark:hover:border-snow-3"
          >
            {paused ? (
              <PlayIcon className="size-4" aria-hidden="true" />
            ) : (
              <PauseIcon className="size-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      <figcaption className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
        À gauche, le geste · à droite, le groupe vu d’en haut
      </figcaption>
    </figure>
  );
}
