'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/app/utils/cn';
import type { BodyZone, OutfitBand } from '@/app/lib/ride-outfit';
import { createSegmentPlayer, type MotionTimeline, type SegmentPlayer } from '@/app/lib/motion/segment-player';
import timelineJson from '@/public/motion/outfit-dress/timeline.json';
import rider from '@/public/motion/outfit-dress/rider.json';
import { OutfitFigure, OutfitFigureKey } from './OutfitFigure';
import { OutfitRide } from './OutfitRide';

/**
 * The rider of the outfit guide as an oil-motion asset: one chained video (base → été → tempéré
 * → frais → froid → hiver, built by `motion/outfit-dress/`) played by segments. When the guide
 * opens the rider dresses itself up to today's band and stops there; a comfort change dresses
 * or undresses from the frame it is on (same <video>, never a new source). Reduced motion jumps
 * straight to the band's frame. The waterproof shell is a dashed hydro outline drawn over the
 * video with the renderer's own geometry (`rider.json`). When the browser cannot play the video
 * or it fails, the SVG map-legend figure (OutfitFigure) takes its place.
 *
 * Once dressed and on screen, the rider rides off (OutfitRide): a plotter wipe to a side view on
 * the bike, four pedal turns, a foot down. A comfort change wipes back to the front view first,
 * re-dresses, then rides again. Reduced motion never rides.
 */

export const OUTFIT_TIMELINE = timelineJson as MotionTimeline;

export type OutfitMotionState = 'base' | 'ete' | 'tempere' | 'frais' | 'froid' | 'hiver';

/** Forecast band → dressed state of the video (Motion Brief `band_to_state`). */
export const BAND_STATE: Record<OutfitBand, OutfitMotionState> = {
  canicule: 'ete',
  chaud: 'ete',
  doux: 'ete',
  tempere: 'tempere',
  frais: 'frais',
  froid: 'froid',
  'tres-froid': 'hiver',
  glacial: 'hiver',
  gel: 'hiver',
};

const ASSET_DIR = '/motion/outfit-dress';
/** CSS box of the figure (Motion Brief destination: max 176×264, 2:3). */
const CSS_WIDTH = 176;
const CSS_HEIGHT = 264;

/** Video source for a theme; `hi` (528 px) on DPR > 2 screens, `lo` (352 px) otherwise. */
export function outfitVideoSrc(theme: 'day' | 'night', dpr: number): string {
  return `${ASSET_DIR}/${theme}-${dpr > 2 ? 'hi' : 'lo'}.mp4`;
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
const readTheme = (): 'day' | 'night' => (document.documentElement.classList.contains('dark') ? 'night' : 'day');

function subscribeReducedMotion(fn: () => void): () => void {
  const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  query?.addEventListener('change', fn);
  return () => query?.removeEventListener('change', fn);
}
const readReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/* ── Component ────────────────────────────────────────────────────────────────────────────── */

interface OutfitMotionProps {
  band: OutfitBand;
  coverage: Record<BodyZone, number>;
  shell: BodyZone[];
  /** Accessible summary of the outfit. */
  label: string;
  className?: string;
}

export function OutfitMotion({ band, coverage, shell, label, className }: OutfitMotionProps): React.ReactElement {
  const playable = useSyncExternalStore(noop, canPlayMp4, () => false);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => 'day' as const);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => false);
  // Chosen once per mount: a resize never swaps the source (oil-motion runtime rule).
  const [dpr] = useState(() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [settledOn, setSettledOn] = useState<OutfitMotionState | null>(null);
  /** The ride-off on screen, in the outfit it started with; `leaving` while it wipes back. */
  const [ride, setRide] = useState<{ state: OutfitMotionState; leaving: boolean } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<SegmentPlayer | null>(null);
  const target = BAND_STATE[band];
  /** State to dress for; read by a player created later (video still loading, theme reload). */
  const targetRef = useRef<OutfitMotionState>(target);
  /** Last state the rider settled on: a theme reload resumes there instead of replaying from base. */
  const settledRef = useRef<OutfitMotionState | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const rideRef = useRef<typeof ride>(null);
  const inViewRef = useRef(false);
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);
  const src = outfitVideoSrc(theme, dpr);

  /** Rides off when the rider is dressed for the target and visible (called from events only). */
  const maybeRide = useCallback((): void => {
    const state = settledRef.current;
    if (reducedRef.current || rideRef.current || !inViewRef.current) return;
    if (!state || state === 'base' || state !== targetRef.current) return;
    rideRef.current = { state, leaving: false };
    setRide(rideRef.current);
  }, []);
  const useVideo = playable && !failed;

  // One player per source. A theme change is a controlled reload that resumes on the hold.
  useEffect(() => {
    const video = videoRef.current;
    if (!useVideo || !video) return;
    let player: SegmentPlayer | null = null;
    const start = (): void => {
      try {
        player = createSegmentPlayer({
          video,
          segments: OUTFIT_TIMELINE.segments,
          states: OUTFIT_TIMELINE.states,
          frameDuration: OUTFIT_TIMELINE.frameDuration,
          initialState: settledRef.current ?? OUTFIT_TIMELINE.initialState,
          reducedMotion,
          onStateChange: (index) => {
            const id = OUTFIT_TIMELINE.states[index].id as OutfitMotionState;
            settledRef.current = id;
            setSettledOn(id);
            maybeRide();
          },
          onError: () => setFailed(true),
        });
      } catch {
        setFailed(true);
        return;
      }
      playerRef.current = player;
      setReady(true);
      player.goTo(targetRef.current);
    };
    const fail = (): void => setFailed(true);
    if (video.readyState >= 2) start();
    else video.addEventListener('loadeddata', start, { once: true });
    video.addEventListener('error', fail);
    return () => {
      video.removeEventListener('loadeddata', start);
      video.removeEventListener('error', fail);
      player?.destroy();
      playerRef.current = null;
    };
  }, [useVideo, src, reducedMotion, maybeRide]);

  // The ride waits until the figure is on screen: nobody should miss it below the fold.
  useEffect(() => {
    const box = boxRef.current;
    if (!useVideo || !box || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        inViewRef.current = entry.isIntersecting;
        if (entry.isIntersecting) maybeRide();
      },
      { threshold: 0.6 }
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, [useVideo, maybeRide]);

  // Comfort or forecast change: on the bike, wipe back to the front view first (onLeft below);
  // standing, dress or undress from the current frame.
  useEffect(() => {
    if (targetRef.current === target) return;
    targetRef.current = target;
    const current = rideRef.current;
    if (current) {
      if (!current.leaving) {
        rideRef.current = { ...current, leaving: true };
        setRide(rideRef.current);
      }
      return;
    }
    playerRef.current?.goTo(target);
  }, [target]);

  const onRideLeft = (): void => {
    rideRef.current = null;
    setRide(null);
    // Settles at once (onStateChange → maybeRide) when the target is the outfit already worn.
    playerRef.current?.goTo(targetRef.current);
  };

  if (!useVideo) {
    return (
      <>
        <OutfitFigure coverage={coverage} shell={shell} label={label} className={className} />
        <figcaption className="mt-2">
          <OutfitFigureKey className="justify-center sm:justify-start" />
        </figcaption>
      </>
    );
  }

  const riding = ride !== null && !reducedMotion;
  const shellOn = shell.length > 0 && settledOn === target && !riding;

  return (
    <>
      <div ref={boxRef} role="img" aria-label={label} className={cn('relative aspect-[2/3] w-full', className)}>
        <video
          ref={videoRef}
          src={src}
          width={CSS_WIDTH}
          height={CSS_HEIGHT}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden="true"
          tabIndex={-1}
          className={cn(
            'sheet-feather absolute inset-0 size-full object-contain transition-opacity duration-300',
            ready ? 'opacity-100' : 'opacity-0'
          )}
        />
        {/* Waterproof shell: dashed hydro contour plotted over the jacket once the rider is dressed. */}
        <svg
          viewBox={rider.viewBox}
          className="pointer-events-none absolute inset-0 size-full"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d={rider.shell}
            fill="none"
            strokeWidth={1.3}
            strokeDasharray="3 2.4"
            strokeLinejoin="round"
            className={cn(
              'stroke-hydro transition-opacity duration-500 dark:stroke-hydro-soft',
              shellOn ? 'opacity-100' : 'opacity-0'
            )}
          />
        </svg>
        {riding && (
          <OutfitRide state={ride.state} theme={theme} shell={shell.length > 0} leaving={ride.leaving} onLeft={onRideLeft} />
        )}
      </div>
      {shell.length > 0 && (
        <figcaption className="mt-2 flex justify-center font-narrow text-legend uppercase tracking-[0.08em] text-ink-3 sm:justify-start dark:text-snow-3">
          <span className="inline-flex items-center gap-1.5">
            <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true" focusable="false">
              <rect x="1" y="1" width="10" height="10" rx="1" fill="none" strokeWidth="1.4" strokeDasharray="2.5 2" className="stroke-hydro dark:stroke-hydro-soft" />
            </svg>
            Imperméable par-dessus
          </span>
        </figcaption>
      )}
    </>
  );
}
