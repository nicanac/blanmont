'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeftIcon, ChevronRightIcon, LockClosedIcon, SparklesIcon } from '@heroicons/react/24/outline';
import type { PhotoAlbum } from '../types';
import AnimatedContent from '../components/reactbits/AnimatedContent';
import { canSeeAlbum, googlePhotoLoader, photoLabel } from './photo';
import LockedCover from './LockedCover';

interface FeaturedReelProps {
  albums: PhotoAlbum[];
  isAuthed: boolean;
  onOpen: (album: PhotoAlbum, cover: HTMLElement | null) => void;
}

/**
 * « À la Une »: the featured albums as large plates on a reel that scrolls sideways (scroll snap,
 * swipe on phones, arrows on desktop). A plate slowly pushes in on its photo while it is hovered;
 * nothing moves by itself, so there is nothing to pause.
 */
export default function FeaturedReel({ albums, isAuthed, onOpen }: FeaturedReelProps): React.ReactElement | null {
  const reelRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback((): void => {
    const reel = reelRef.current;
    if (!reel) return;
    const max = reel.scrollWidth - reel.clientWidth;
    setEdges({ start: reel.scrollLeft <= 4, end: reel.scrollLeft >= max - 4 });
  }, []);

  useEffect(() => {
    const reel = reelRef.current;
    if (!reel) return undefined;
    measure();
    reel.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      reel.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [measure, albums.length]);

  if (albums.length === 0) return null;

  const scroll = (direction: 1 | -1): void => {
    const reel = reelRef.current;
    if (!reel) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    reel.scrollBy({ left: direction * reel.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <section aria-labelledby="une-title" className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand dark:text-brand-soft">
            <SparklesIcon className="size-4" aria-hidden="true" />
            <span>Sélection de la rédaction</span>
          </p>
          <h2 id="une-title" className="font-wide text-2xl font-extrabold uppercase leading-none text-ink sm:text-3xl dark:text-snow">
            À la Une
          </h2>
        </div>
        {albums.length > 1 && (
          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={() => scroll(-1)}
              disabled={edges.start}
              aria-label="Albums à la une précédents"
              className="flex size-11 cursor-pointer items-center justify-center rounded-sm border border-line bg-white text-ink transition-colors hover:border-ink active:translate-y-px disabled:cursor-default disabled:opacity-35 disabled:hover:border-line dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3"
            >
              <ChevronLeftIcon className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              disabled={edges.end}
              aria-label="Albums à la une suivants"
              className="flex size-11 cursor-pointer items-center justify-center rounded-sm border border-line bg-white text-ink transition-colors hover:border-ink active:translate-y-px disabled:cursor-default disabled:opacity-35 disabled:hover:border-line dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3"
            >
              <ChevronRightIcon className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <AnimatedContent
        ref={reelRef}
        direction="horizontal"
        distance={48}
        duration={0.8}
        stagger={0.08}
        threshold={0.15}
        role="list"
        aria-label="Albums à la une"
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:scroll-px-0 sm:px-0"
      >
        {albums.map((album) => (
          <FeaturedPlate key={album.id} album={album} accessible={canSeeAlbum(album, isAuthed)} onOpen={onOpen} />
        ))}
      </AnimatedContent>
    </section>
  );
}

function FeaturedPlate({
  album,
  accessible,
  onOpen,
}: {
  album: PhotoAlbum;
  accessible: boolean;
  onOpen: FeaturedReelProps['onOpen'];
}): React.ReactElement {
  const coverRef = useRef<HTMLDivElement>(null);
  return (
    <div role="listitem" className="w-[84%] shrink-0 snap-start sm:w-[calc(50%-0.5rem)] lg:w-[calc(40%-0.5rem)]">
      <button
        type="button"
        onClick={() => onOpen(album, coverRef.current)}
        className="group relative block w-full cursor-pointer overflow-hidden rounded-sm border border-ink text-left dark:border-snow-3"
      >
        <div ref={coverRef} className="relative aspect-4/3 w-full overflow-hidden bg-night-3 sm:aspect-16/10">
          {album.coverUrl ? (
            <Image
              src={album.coverUrl}
              loader={googlePhotoLoader}
              alt=""
              fill
              sizes="(max-width: 640px) 84vw, (max-width: 1024px) 50vw, 40vw"
              className="object-cover transition-transform duration-[4000ms] ease-out motion-safe:group-hover:scale-110 motion-safe:group-focus-visible:scale-110"
            />
          ) : (
            <LockedCover />
          )}
        </div>
        {/* Legend band: ink on the photo, never a gradient over the type. Its text is the button's
            name, so a voice-control user can say what is written (WCAG 2.5.3). */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 border-t border-night-line bg-ink/88 px-4 py-3 text-white">
          <div className="min-w-0 space-y-0.5">
            <p className="font-narrow text-legend font-bold uppercase tracking-[0.08em] text-snow-3 tabular-nums">
              {album.year} · {album.category}
            </p>
            <p className="truncate font-semiwide text-sm font-extrabold uppercase tracking-tight sm:text-base">
              {album.title}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-sm bg-brand px-2 py-1 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-white tabular-nums">
            {!accessible && <LockClosedIcon className="size-3" aria-hidden="true" />}
            {photoLabel(album.photoCount)}
          </span>
        </div>
      </button>
    </div>
  );
}
