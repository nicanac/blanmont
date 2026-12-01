'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { HeartLineMark } from '@/app/components/brand/HeartLineMark';
import { polylineToShape } from '../lib/route-shape';
import { cn } from '@/app/utils/cn';

interface TraceArtworkProps {
  name: string;
  photo: string | null;
  fallbackPhoto?: string | null;
  polyline?: string | null;
  sizes: string;
  alt?: string;
  className?: string;
  /** Zooms the photo slightly when the parent `.group` is hovered. */
  hoverZoom?: boolean;
  /** Loads the photo eagerly (the hero of a route sheet). */
  priority?: boolean;
}

/**
 * The picture of a route: its cover photo (falling back to a secondary map URL on error),
 * else its own track drawn from the polyline on the kilometric grid, else the Heart Line mark.
 */
export default function TraceArtwork({
  name,
  photo,
  fallbackPhoto = null,
  polyline,
  sizes,
  alt = '',
  className,
  hoverZoom = true,
  priority = false,
}: TraceArtworkProps): React.ReactElement {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const activePhoto =
    photo && !failedUrls.includes(photo)
      ? photo
      : fallbackPhoto && !failedUrls.includes(fallbackPhoto)
        ? fallbackPhoto
        : null;
  const shape = useMemo(
    () => (activePhoto ? null : polylineToShape(polyline)),
    [activePhoto, polyline]
  );

  if (activePhoto) {
    return (
      <div className={cn('relative overflow-hidden bg-paper-2 dark:bg-night-3', className)}>
        <Image
          src={activePhoto}
          alt={alt}
          fill
          unoptimized
          priority={priority}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          sizes={sizes}
          onError={() =>
            setFailedUrls((prev) => (prev.includes(activePhoto) ? prev : [...prev, activePhoto]))
          }
          className={cn(
            'object-cover object-center',
            hoverZoom && 'transition-transform duration-700 ease-(--ease-plot) group-hover:scale-[1.04] motion-reduce:transition-none'
          )}
        />
      </div>
    );
  }

  return (
    <div className={cn('relative overflow-hidden bg-paper-2 map-grid [--grid:32px] dark:bg-night-3', className)}>
      {shape ? (
        <svg
          viewBox="0 0 400 300"
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 size-full"
          role="img"
          aria-label={`Tracé de ${name}`}
        >
          <path
            d={shape.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="text-hydro dark:text-hydro-soft"
          />
          {/* Departure: the geodetic point of the sheet. */}
          <path
            d={`M${shape.start.x} ${shape.start.y - 7}L${shape.start.x + 6.5} ${shape.start.y + 4.5}L${shape.start.x - 6.5} ${shape.start.y + 4.5}Z`}
            className="fill-paper stroke-ink dark:fill-night dark:stroke-snow"
            strokeWidth={1.5}
          />
          <circle cx={shape.start.x} cy={shape.start.y + 0.8} r={1.4} className="fill-ink dark:fill-snow" />
          {!shape.loop && (
            <circle
              cx={shape.end.x}
              cy={shape.end.y}
              r={4}
              className="fill-brand stroke-paper dark:stroke-night"
              strokeWidth={1.5}
            />
          )}
        </svg>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <HeartLineMark className="size-8 text-brand-vif/70" title="Aperçu du parcours indisponible" />
        </div>
      )}
    </div>
  );
}
