'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowTopRightOnSquareIcon,
  CameraIcon,
  LockClosedIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import type { PhotoAlbum } from '../types';
import { loginUrlFor } from '../lib/auth/safe-redirect';
import { canSeeAlbum, googlePhotoLoader, photoLabel } from './photo';
import LockedCover from './LockedCover';

/** Prints shown by the cover when it is hovered: the cover, then the first photos of the album. */
const PREVIEW_PRINTS = 5;
const PREVIEW_INTERVAL_MS = 1100;

interface AlbumCardProps {
  album: PhotoAlbum;
  isAuthed: boolean;
  /** Opens the album; `cover` is the element the dialog cover grows out of. */
  onOpen: (album: PhotoAlbum, cover: HTMLElement | null) => void;
}

/**
 * One album of the archive, printed as a plate: cover, year, theme, access and count. Hovering or
 * focusing a plate the reader may open leafs through its first photos like a flip book, with a tick
 * per print; the photos are only fetched on that first hover, and never for a locked album.
 */
export default function AlbumCard({ album, isAuthed, onOpen }: AlbumCardProps): React.ReactElement {
  const coverRef = useRef<HTMLDivElement>(null);
  const accessible = canSeeAlbum(album, isAuthed);
  const prints = accessible ? previewPrints(album) : [album.coverUrl];
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState(false);
  const [frame, setFrame] = useState(0);

  // Leaf through the prints while the plate is hovered or focused, unless motion is reduced.
  useEffect(() => {
    if (!active || prints.length < 2) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => setFrame((f) => (f + 1) % prints.length), PREVIEW_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [active, prints.length]);

  const start = (event: React.PointerEvent | React.FocusEvent): void => {
    if ('pointerType' in event && event.pointerType !== 'mouse') return;
    setArmed(true);
    setActive(true);
  };
  const stop = (event?: React.FocusEvent): void => {
    if (event && event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setActive(false);
    setFrame(0);
  };

  const open = (): void => onOpen(album, coverRef.current);

  return (
    <article
      onPointerEnter={start}
      onPointerLeave={() => stop()}
      onFocus={start}
      onBlur={stop}
      className="group relative flex h-full flex-col overflow-hidden rounded-sm border border-line bg-white shadow-2xs transition-[border-color,box-shadow,translate] duration-300 ease-(--ease-plot) hover:border-ink hover:shadow-md motion-safe:hover:-translate-y-0.5 dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3"
    >
      {/* Cover: a mouse shortcut to the album; keyboard readers use the « Explorer » button below. */}
      <div
        ref={coverRef}
        data-album-cover={album.id}
        onClick={open}
        className="relative aspect-16/10 w-full cursor-pointer overflow-hidden border-b border-line bg-paper-2 dark:border-night-line dark:bg-night-3"
      >
        {album.coverUrl ? (
          <Image
            src={album.coverUrl}
            loader={googlePhotoLoader}
            alt={album.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover object-center transition-transform duration-700 ease-(--ease-plot) motion-safe:group-hover:scale-[1.04]"
          />
        ) : (
          <LockedCover />
        )}

        {armed &&
          prints.slice(1).map((src, i) => (
            <Image
              key={src + i}
              src={src}
              loader={googlePhotoLoader}
              alt=""
              aria-hidden="true"
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className={`object-cover object-center transition-[opacity,scale] duration-500 ease-(--ease-plot) motion-safe:group-hover:scale-[1.04] ${
                frame === i + 1 ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}

        {/* Year, theme and access */}
        <div className="absolute inset-x-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1.5">
          <span className="rounded-sm bg-ink/90 px-2 py-0.5 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-white tabular-nums">
            {album.year}
          </span>
          <span className="rounded-sm border border-line bg-paper/95 px-2 py-0.5 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink dark:border-night-line dark:bg-night-2/95 dark:text-snow">
            {album.category}
          </span>
          {album.isPublic ? (
            <span className="rounded-sm bg-vert-strong/90 px-2 py-0.5 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-white">
              Public
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-sm bg-ink/90 px-2 py-0.5 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-white">
              <LockClosedIcon className="size-3 text-white" aria-hidden="true" />
              <span>Membres</span>
            </span>
          )}
        </div>

        {/* Photo count sits bottom right so it never competes with the badge row (#307) */}
        <div className="absolute bottom-2.5 right-2.5 z-10">
          <span className="flex items-center gap-1.5 rounded-sm bg-ink/85 px-2 py-1 font-narrow text-xs font-bold tabular-nums text-white">
            <CameraIcon className="size-3.5 text-white/90" aria-hidden="true" />
            <span>{photoLabel(album.photoCount)}</span>
          </span>
        </div>

        {album.featured && (
          <div className="absolute bottom-2.5 left-2.5 z-10">
            <span className="flex items-center gap-1 rounded-sm bg-brand px-2 py-0.5 font-narrow text-legend font-bold uppercase tracking-[0.07em] text-white shadow-2xs">
              <SparklesIcon className="size-3" aria-hidden="true" />
              <span>À la Une</span>
            </span>
          </div>
        )}

        {/* Flip-book ticks: one per print, the current one inked in route red */}
        {armed && prints.length > 1 && (
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-10 flex gap-0.5 px-0.5 pb-0.5">
            {prints.map((src, i) => (
              <span
                key={src + i}
                className={`h-0.5 flex-1 transition-colors duration-300 ${frame === i ? 'bg-brand-vif' : 'bg-white/45'}`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Text */}
      <div className="flex flex-1 flex-col justify-between space-y-3 p-4 sm:p-5">
        <div className="space-y-1.5">
          <h2
            onClick={open}
            className="cursor-pointer font-semiwide text-base font-extrabold leading-snug text-ink transition-colors duration-150 group-hover:text-brand dark:text-white dark:group-hover:text-brand-soft"
          >
            {album.title}
          </h2>
          {album.description && (
            <p className="line-clamp-2 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{album.description}</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line pt-3 dark:border-night-line">
          <button
            type="button"
            onClick={open}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-line bg-paper-2 px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink transition-colors hover:bg-line active:translate-y-px dark:border-night-line dark:bg-night-3 dark:text-snow dark:hover:bg-night-line-strong"
          >
            {!accessible && <LockClosedIcon className="size-3.5 text-brand-vif" aria-hidden="true" />}
            <span>{accessible ? `Explorer (${album.photoCount})` : 'Accès membre'}</span>
          </button>

          {accessible && album.externalAlbumUrl ? (
            <a
              href={album.externalAlbumUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 px-2 py-2 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand transition-colors hover:text-brand-strong dark:text-brand-soft"
            >
              <span>Google Photos</span>
              <ArrowTopRightOnSquareIcon className="size-3.5" aria-hidden="true" />
            </a>
          ) : !accessible ? (
            <Link
              href={loginUrlFor(`/galerie?album=${album.id}`)}
              className="inline-flex min-h-[44px] items-center gap-1 px-2 py-2 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand transition-colors hover:text-brand-strong dark:text-brand-soft"
            >
              <span>Connexion</span>
              <ArrowTopRightOnSquareIcon className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}

/** The cover followed by the first photos that are not the cover itself. */
function previewPrints(album: PhotoAlbum): string[] {
  const rest = (album.images ?? []).filter((src) => src !== album.coverUrl);
  return [album.coverUrl, ...rest].slice(0, PREVIEW_PRINTS);
}
