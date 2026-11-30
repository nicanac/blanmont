'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import polylineCodec from '@mapbox/polyline';
import { MapIcon, PhotoIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import TraceArtwork from './TraceArtwork';
import ElevationProfile from './ElevationProfile';

const TraceDetailMap = dynamic(() => import('./TraceDetailMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] sm:h-[420px] w-full items-center justify-center bg-paper-2 text-sm text-ink-3 dark:bg-night-3 dark:text-snow-3">
      Chargement de la carte interactive…
    </div>
  ),
});

export interface TraceInteractiveRouteProps {
  name: string;
  polyline?: string | null;
  bounds?: [[number, number], [number, number]];
  elevationProfile?: [number, number][];
  photo?: string | null;
  distanceKm?: number;
}

/**
 * Interactive route cartouche on `/traces/[id]`: combines live Leaflet map (`TraceDetailMap`)
 * with synced bistre `ElevationProfile` and an optional cover-photo tab when both exist,
 * falling back to `TraceArtwork` when no geometry is stored.
 */
export default function TraceInteractiveRoute({
  name,
  polyline: encoded,
  bounds,
  elevationProfile,
  photo,
  distanceKm,
}: TraceInteractiveRouteProps): React.ReactElement | null {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'photo'>(encoded ? 'map' : 'photo');

  const positions = useMemo<[number, number][]>(() => {
    if (!encoded) return [];
    try {
      return (polylineCodec.decode(encoded) as [number, number][]).filter(
        ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
      );
    } catch {
      return [];
    }
  }, [encoded]);

  const hasPolyline = positions.length >= 2;
  const hasElevation = Array.isArray(elevationProfile) && elevationProfile.length >= 2;
  const hasPhoto = Boolean(photo);

  const activePoint = useMemo<[number, number] | null>(() => {
    if (hoverIndex === null || !hasPolyline || !hasElevation) return null;
    const ratio = hoverIndex / Math.max(1, elevationProfile.length - 1);
    const targetIdx = Math.min(positions.length - 1, Math.max(0, Math.round(ratio * (positions.length - 1))));
    return positions[targetIdx] ?? null;
  }, [hoverIndex, hasPolyline, hasElevation, elevationProfile, positions]);

  if (!hasPolyline && !hasPhoto && !hasElevation) {
    return null;
  }

  return (
    <figure className="overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">
      {hasPolyline && hasPhoto && (
        <div className="flex items-center justify-between border-b border-line bg-paper-2 px-4 py-2 dark:border-night-line dark:bg-night-3">
          <span className="font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
            Visualisation du parcours
          </span>
          <div className="inline-flex rounded-md border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-2">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              aria-pressed={viewMode === 'map'}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-sm px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] transition-colors',
                viewMode === 'map'
                  ? 'bg-ink text-paper dark:bg-snow dark:text-night'
                  : 'text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow'
              )}
            >
              <MapIcon className="size-3.5" aria-hidden="true" />
              Carte
            </button>
            <button
              type="button"
              onClick={() => setViewMode('photo')}
              aria-pressed={viewMode === 'photo'}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-sm px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] transition-colors',
                viewMode === 'photo'
                  ? 'bg-ink text-paper dark:bg-snow dark:text-night'
                  : 'text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow'
              )}
            >
              <PhotoIcon className="size-3.5" aria-hidden="true" />
              Photo
            </button>
          </div>
        </div>
      )}

      {hasPolyline && viewMode === 'map' ? (
        <TraceDetailMap
          name={name}
          polyline={encoded!}
          bounds={bounds}
          activePoint={activePoint}
        />
      ) : (hasPhoto || hasPolyline) ? (
        <TraceArtwork
          name={name}
          alt={`Aperçu du parcours ${name}`}
          photo={photo ?? null}
          polyline={encoded}
          sizes="(max-width: 1024px) 100vw, 66vw"
          hoverZoom={false}
          priority
          className="aspect-[16/9]"
        />
      ) : null}

      {hasElevation && (
        <ElevationProfile
          points={elevationProfile!}
          totalDistanceKm={distanceKm}
          activeIndex={hoverIndex}
          onHoverIndex={setHoverIndex}
        />
      )}

      {!hasElevation && !hasPhoto && hasPolyline && (
        <figcaption className="border-t border-line bg-white px-4 py-2.5 text-xs text-ink-3 dark:border-night-line dark:bg-night-2 dark:text-snow-3">
          Tracé interactif · départ au repère vert, arrivée au repère noir
        </figcaption>
      )}
    </figure>
  );
}
