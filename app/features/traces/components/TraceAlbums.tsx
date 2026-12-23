'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDaysIcon, CameraIcon, LinkIcon, LockClosedIcon, MapPinIcon } from '@heroicons/react/20/solid';
import AnimatedContent from '@/app/components/reactbits/AnimatedContent';
import BounceCards from '@/app/components/reactbits/BounceCards';
import Badge from '@/app/components/ui/Badge';
import { PHOTO_WIDTH, albumImages, photoLabel, photoSrc } from '@/app/galerie/photo';
import { formatShortDate } from '@/app/utils/date';
import { cn } from '@/app/utils/cn';
import type { TraceAlbumMatch, TraceAlbums as TraceAlbumsData } from '@/app/lib/trace-links';

const sectionTitle = 'font-semiwide text-lg font-extrabold text-ink dark:text-snow';
const FAN_PRINTS = 5;

/** The gallery address that opens an album, and one of its photos (0-based) when given. */
export function albumHref(albumId: string, photo?: number): string {
  const params = new URLSearchParams({ album: albumId });
  if (photo !== undefined && photo >= 0) params.set('photo', String(photo + 1));
  return `/galerie?${params.toString()}`;
}

interface FanPrint {
  src: string;
  label: string;
  href: string;
}

/**
 * The prints of the fan: the covers of the linked albums when there are several, else the first
 * photos of the one album. A members-only album only lends its cover (the page is the same for
 * visitors and members), as on the gallery's own plates.
 */
export function fanPrints(linked: readonly TraceAlbumMatch[]): FanPrint[] {
  if (linked.length === 0) return [];
  if (linked.length === 1) {
    const { album } = linked[0];
    const photos = album.isPublic ? albumImages(album) : album.coverUrl ? [album.coverUrl] : [];
    return photos.slice(0, FAN_PRINTS).map((src, i) => ({
      src: photoSrc(src, PHOTO_WIDTH.print),
      label: `Ouvrir la photo ${i + 1} de l’album « ${album.title} »`,
      href: albumHref(album.id, album.isPublic ? i : undefined),
    }));
  }
  return linked
    .filter(({ album }) => Boolean(album.coverUrl))
    .slice(0, FAN_PRINTS)
    .map(({ album }) => ({
      src: photoSrc(album.coverUrl, PHOTO_WIDTH.print),
      label: `Ouvrir l’album « ${album.title} »`,
      href: albumHref(album.id),
    }));
}

/** Why a suggested album is offered, in words: "Huy", "créé après la sortie du 14 mars 2025". */
function SuggestionReasons({ match }: { match: TraceAlbumMatch }): React.ReactElement {
  return (
    <span className="mt-2 flex flex-wrap gap-1.5">
      {match.places.map((place) => (
        <Badge key={place} variant="paper" size="sm" icon={MapPinIcon}>
          {place}
        </Badge>
      ))}
      {match.reasons.includes('date') && match.ride && (
        <Badge variant="warning" size="sm" icon={CalendarDaysIcon}>
          {match.album.takenFrom ? 'Photos du' : 'Après la sortie du'} {formatShortDate(match.ride.isoDate)}
        </Badge>
      )}
    </span>
  );
}

/** One album as a plate: cover, title, season, count, access and the ride it was taken on. */
function AlbumPlate({ match, suggestion = false }: { match: TraceAlbumMatch; suggestion?: boolean }): React.ReactElement {
  const { album, ride } = match;
  const count = Number(album.photoCount) || albumImages(album).length;
  return (
    <Link
      href={albumHref(album.id)}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-sm border bg-white transition-[border-color,box-shadow,translate] duration-300 ease-(--ease-plot) hover:border-ink hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-safe:hover:-translate-y-0.5 dark:bg-night-2 dark:hover:border-snow-3',
        suggestion ? 'border-dashed border-line-strong dark:border-night-line-strong' : 'border-line dark:border-night-line'
      )}
    >
      <span className="relative block aspect-16/10 w-full overflow-hidden border-b border-line bg-paper-2 dark:border-night-line dark:bg-night-3">
        {album.coverUrl ? (
          <Image
            src={photoSrc(album.coverUrl, PHOTO_WIDTH.card)}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-(--ease-plot) motion-safe:group-hover:scale-[1.04]"
          />
        ) : (
          <CameraIcon className="absolute inset-0 m-auto size-8 text-ink-3 dark:text-snow-3" aria-hidden="true" />
        )}
        <span className="absolute inset-x-2 top-2 flex flex-wrap gap-1.5">
          {suggestion ? (
            <Badge variant="paper" size="sm">
              Suggestion
            </Badge>
          ) : match.reasons.includes('photo-link') && !match.reasons.includes('ride') && !match.reasons.includes('trace') ? (
            <Badge variant="paper" size="sm" icon={LinkIcon}>
              Album du parcours
            </Badge>
          ) : null}
          {!album.isPublic && (
            <Badge variant="neutral" size="sm" icon={LockClosedIcon}>
              Membres
            </Badge>
          )}
        </span>
      </span>
      <span className="flex flex-1 flex-col p-3.5">
        <span className="line-clamp-2 font-semiwide text-sm font-extrabold text-ink dark:text-snow">{album.title}</span>
        <span className="mt-1 font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
          {[album.year, count > 0 && photoLabel(count)].filter(Boolean).join(' · ')}
        </span>
        {!suggestion && ride && (
          <span className="mt-2 inline-flex items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand-strong dark:text-brand-soft">
            <CalendarDaysIcon className="size-3.5" aria-hidden="true" />
            Sortie du {formatShortDate(ride.isoDate)}
          </span>
        )}
        {suggestion && <SuggestionReasons match={match} />}
      </span>
    </Link>
  );
}

interface TraceAlbumsProps {
  albums: TraceAlbumsData;
}

/**
 * « Albums photo » on the route sheet: the gallery albums linked to this trace or to one of its
 * rides, fanned out as prints (React Bits BounceCards) above their plates, then the albums that
 * could belong to it (same place, created right after a ride), marked as suggestions. Every plate
 * opens the album in the gallery, which keeps members-only albums behind the login.
 */
export default function TraceAlbums({ albums }: TraceAlbumsProps): React.ReactElement | null {
  const router = useRouter();
  const { linked, suggested } = albums;
  if (linked.length === 0 && suggested.length === 0) return null;

  const prints = fanPrints(linked);
  const photoTotal = linked.reduce((sum, m) => sum + (Number(m.album.photoCount) || 0), 0);

  return (
    <section aria-labelledby="trace-albums" className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trace-albums" className={sectionTitle}>
          Albums photo
        </h2>
        {linked.length > 0 && (
          <p className="font-narrow text-sm text-ink-3 tabular-nums dark:text-snow-3">
            {linked.length} {linked.length > 1 ? 'albums' : 'album'}
            {photoTotal > 0 && ` · ${photoLabel(photoTotal)}`}
          </p>
        )}
      </div>

      {linked.length > 0 && (
        <div className="space-y-4">
          {prints.length >= 3 && (
            <div className="flex justify-center overflow-hidden rounded-sm border border-line bg-paper-2 py-3 dark:border-night-line dark:bg-night-3">
              <BounceCards
                images={prints.map(({ src, label }) => ({ src, label }))}
                containerWidth={320}
                containerHeight={150}
                cardSize={112}
                spread={50}
                rotation={7}
                pushDistance={36}
                hoverScale={1.12}
                borderWidth={4}
                radius={2}
                animationDelay={0.2}
                animationStagger={0.07}
                bounciness={0.45}
                onCardClick={(index) => {
                  const print = prints[index];
                  if (print) router.push(print.href);
                }}
              />
            </div>
          )}
          <AnimatedContent
            distance={32}
            duration={0.7}
            stagger={0.08}
            threshold={0.15}
            role="list"
            aria-label="Albums de ce parcours"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {linked.map((match) => (
              <div role="listitem" key={match.album.id}>
                <AlbumPlate match={match} />
              </div>
            ))}
          </AnimatedContent>
        </div>
      )}

      {suggested.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Albums qui pourraient correspondre
            </h3>
            <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">
              Repérés d’après le lieu ou la date d’une sortie, pas encore liés à ce parcours.
            </p>
          </div>
          <AnimatedContent
            distance={24}
            duration={0.6}
            stagger={0.06}
            threshold={0.15}
            role="list"
            aria-label="Albums suggérés"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            {suggested.map((match) => (
              <div role="listitem" key={match.album.id}>
                <AlbumPlate match={match} suggestion />
              </div>
            ))}
          </AnimatedContent>
        </div>
      )}
    </section>
  );
}
