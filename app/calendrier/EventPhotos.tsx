'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowRightIcon,
  CameraIcon,
  LinkIcon,
  LockClosedIcon,
  PlusIcon,
  XMarkIcon,
} from '@heroicons/react/20/solid';
import AnimatedContent from '../components/reactbits/AnimatedContent';
import BounceCards from '../components/reactbits/BounceCards';
import Badge from '../components/ui/Badge';
import { PHOTO_WIDTH, photoLabel, photoSrc } from '../galerie/photo';
import { formatShortDate } from '../utils/date';
import { cn } from '../utils/cn';
import type { EventAlbum } from '../lib/event-albums';

const FAN_PRINTS = 5;

/** The gallery address that opens an album, and one of its photos (0-based) when given. */
export function albumHref(albumId: string, photo?: number): string {
  const params = new URLSearchParams({ album: albumId });
  if (photo !== undefined && photo >= 0) params.set('photo', String(photo + 1));
  return `/galerie?${params.toString()}`;
}

/** "Photos du 23 mai 2026", "Photos du 23 au 24 mai 2026". */
export function takenLabel(album: Pick<EventAlbum, 'takenFrom' | 'takenTo'>): string {
  if (!album.takenFrom) return '';
  if (!album.takenTo || album.takenTo === album.takenFrom) return `Photos du ${formatShortDate(album.takenFrom)}`;
  return `Photos du ${formatShortDate(album.takenFrom)} au ${formatShortDate(album.takenTo)}`;
}

/** Prints of the fan: the photos of the first public album, else the covers of the albums. */
function fanPrints(albums: readonly EventAlbum[]): { src: string; label: string; href: string }[] {
  const first = albums[0];
  if (!first) return [];
  if (first.images.length >= 3) {
    return first.images.slice(0, FAN_PRINTS).map((src, i) => ({
      src: photoSrc(src, PHOTO_WIDTH.print),
      label: `Ouvrir la photo ${i + 1} de l’album « ${first.title} »`,
      href: albumHref(first.id, i),
    }));
  }
  return albums
    .filter((a) => a.coverUrl)
    .slice(0, FAN_PRINTS)
    .map((a) => ({ src: photoSrc(a.coverUrl, PHOTO_WIDTH.print), label: `Ouvrir l’album « ${a.title} »`, href: albumHref(a.id) }));
}

function AlbumThumb({ album }: { album: EventAlbum }): React.ReactElement {
  return (
    <span className="relative block h-12 w-16 shrink-0 overflow-hidden rounded-sm border border-line bg-paper-2 dark:border-night-line dark:bg-night-2">
      {album.coverUrl ? (
        <Image src={photoSrc(album.coverUrl, PHOTO_WIDTH.strip)} alt="" fill unoptimized sizes="64px" className="object-cover" />
      ) : (
        <CameraIcon className="absolute inset-0 m-auto size-5 text-ink-3 dark:text-snow-3" aria-hidden="true" />
      )}
    </span>
  );
}

function AlbumMeta({ album }: { album: EventAlbum }): React.ReactElement {
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
      {album.photoCount > 0 && <span>{photoLabel(album.photoCount)}</span>}
      {album.takenFrom && <span>{takenLabel(album)}</span>}
      {!album.isPublic && (
        <Badge variant="paper" size="sm" icon={LockClosedIcon}>
          Membres
        </Badge>
      )}
    </span>
  );
}

interface EventPhotosProps {
  eventId: string;
  isoDate: string;
  /** Albums linked to the ride. */
  albums?: EventAlbum[];
  /** Albums linked to no ride whose photos were taken on the ride's day (admins only). */
  candidates?: EventAlbum[];
  isAdmin: boolean;
  /** The ride is over: an admin is offered to add its album. */
  eventDone: boolean;
}

/**
 * « Photos de la sortie » on a ride's sheet: the gallery albums linked to the ride, fanned out as
 * prints (React Bits BounceCards) with a line per album; for admins, the albums taken on the
 * ride's day that no ride has yet, each linked in one click, and a shortcut to add the album.
 */
export default function EventPhotos({
  eventId,
  isoDate,
  albums = [],
  candidates = [],
  isAdmin,
  eventDone,
}: EventPhotosProps): React.ReactElement | null {
  const router = useRouter();
  const [linked, setLinked] = useState<EventAlbum[]>(albums);
  const [offered, setOffered] = useState<EventAlbum[]>(candidates);
  const [busy, setBusy] = useState<string | null>(null);

  const showAdmin = isAdmin && (eventDone || linked.length > 0 || offered.length > 0);
  if (linked.length === 0 && !showAdmin) return null;

  const prints = fanPrints(linked);
  const photoTotal = linked.reduce((sum, a) => sum + a.photoCount, 0);

  const setLink = async (album: EventAlbum, link: boolean): Promise<void> => {
    setBusy(album.id);
    try {
      const res = await fetch('/api/admin/galerie/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ albumId: album.id, eventId: link ? eventId : null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'La liaison de l’album a échoué.');
      if (link) {
        setOffered((list) => list.filter((a) => a.id !== album.id));
        setLinked((list) => [album, ...list]);
        toast.success(`« ${album.title} » est lié à cette sortie.`);
      } else {
        setLinked((list) => list.filter((a) => a.id !== album.id));
        // Back among the candidates when its photos were taken that day.
        if (album.takenFrom && album.takenFrom <= isoDate && isoDate <= (album.takenTo ?? album.takenFrom)) {
          setOffered((list) => [album, ...list]);
        }
        toast.success(`« ${album.title} » n’est plus lié à cette sortie.`);
      }
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      aria-labelledby={`photos-${eventId}`}
      className="space-y-3.5 rounded-lg border border-line bg-white p-4 sm:p-5 dark:border-night-line dark:bg-night-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 dark:border-night-line">
        <div className="flex items-center gap-2">
          <CameraIcon className="size-4 shrink-0 text-ink dark:text-white" aria-hidden="true" />
          <h3 id={`photos-${eventId}`} className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            Photos de la sortie
          </h3>
        </div>
        {linked.length > 0 && (
          <span className="font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
            {linked.length} {linked.length > 1 ? 'albums' : 'album'}
            {photoTotal > 0 && ` · ${photoLabel(photoTotal)}`}
          </span>
        )}
      </div>

      {linked.length > 0 && (
        <div className="space-y-3">
          {prints.length >= 3 && (
            <div className="flex justify-center overflow-hidden rounded-md border border-line bg-paper-2 py-2 dark:border-night-line dark:bg-night-2">
              <BounceCards
                images={prints.map(({ src, label }) => ({ src, label }))}
                containerWidth={300}
                containerHeight={140}
                cardSize={100}
                spread={46}
                rotation={7}
                pushDistance={32}
                hoverScale={1.12}
                borderWidth={4}
                radius={2}
                animationDelay={0.15}
                animationStagger={0.07}
                bounciness={0.45}
                onCardClick={(index) => {
                  const print = prints[index];
                  if (print) router.push(print.href);
                }}
              />
            </div>
          )}
          <AnimatedContent trigger="mount" distance={16} duration={0.5} stagger={0.06} className="space-y-2">
            {linked.map((album) => (
              <div
                key={album.id}
                className="flex items-center gap-3 rounded-md border border-line bg-paper px-2.5 py-2 dark:border-night-line dark:bg-night-2"
              >
                <Link
                  href={albumHref(album.id)}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <AlbumThumb album={album} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink group-hover:underline dark:text-white">
                      {album.title}
                    </span>
                    <AlbumMeta album={album} />
                  </span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 dark:text-snow-3"
                    aria-hidden="true"
                  />
                  <span className="sr-only">, voir l’album</span>
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void setLink(album, false)}
                    disabled={busy !== null}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-paper-2 hover:text-brand disabled:opacity-50 dark:text-snow-3 dark:hover:bg-night-3"
                    title="Délier cet album de la sortie"
                  >
                    <XMarkIcon className="size-4" aria-hidden="true" />
                    <span className="sr-only">Délier « {album.title} » de la sortie</span>
                  </button>
                )}
              </div>
            ))}
          </AnimatedContent>
        </div>
      )}

      {showAdmin && offered.length > 0 && (
        <div className="space-y-2">
          <div>
            <h4 className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ambre-ink dark:text-ambre">
              Albums du {formatShortDate(isoDate)} à lier
            </h4>
            <p className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">
              Photos prises le jour de la sortie, pas encore liées à une sortie.
            </p>
          </div>
          <AnimatedContent trigger="mount" distance={16} duration={0.5} stagger={0.06} className="space-y-2">
            {offered.map((album) => (
              <div
                key={album.id}
                className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-line-strong px-2.5 py-2 dark:border-night-line-strong"
              >
                <AlbumThumb album={album} />
                <span className="min-w-0 flex-1">
                  <Link
                    href={albumHref(album.id)}
                    className="block truncate text-sm font-bold text-ink hover:underline dark:text-white"
                  >
                    {album.title}
                  </Link>
                  <AlbumMeta album={album} />
                </span>
                <button
                  type="button"
                  onClick={() => void setLink(album, true)}
                  disabled={busy !== null}
                  className={cn(
                    'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-brand px-3 text-xs font-bold uppercase tracking-[0.06em] text-brand transition-colors hover:bg-brand hover:text-white disabled:opacity-50',
                    busy === album.id && 'animate-pulse'
                  )}
                >
                  <LinkIcon className="size-4" aria-hidden="true" />
                  {busy === album.id ? 'Liaison…' : 'Lier à cette sortie'}
                </button>
              </div>
            ))}
          </AnimatedContent>
        </div>
      )}

      {showAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 dark:border-night-line">
          {linked.length === 0 && offered.length === 0 && (
            <p className="text-xs text-ink-3 dark:text-snow-3">Aucun album de la galerie n’a de photos prises ce jour-là.</p>
          )}
          <Link
            href={`/admin/galerie?event=${encodeURIComponent(eventId)}`}
            className="ml-auto inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            {linked.length > 0 ? 'Ajouter un autre album' : 'Ajouter l’album de la sortie'}
          </Link>
        </div>
      )}
    </section>
  );
}
