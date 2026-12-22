'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import polylineCodec from '@mapbox/polyline';
import { MapIcon, PhotoIcon } from '@heroicons/react/24/outline';
import { formatKm, formatMeters } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import { SkeletonMap, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';
import type { Streamed } from '@/app/components/carte/Streamed';
import type { PlacedKeyPoint } from '@/app/features/planner/lib/key-points';
import TraceArtwork from './TraceArtwork';
import ElevationProfile from './ElevationProfile';
import type { RouteWindReading } from '../lib/wind-along';

/**
 * The interactive map while Leaflet loads (client only, its own chunk): the territory's contour
 * lines at the map's exact height, so the profile under it never moves when the map lands.
 */
export function TraceMapSkeleton(): React.ReactElement {
  return (
    <SkeletonRegion label="Chargement de la carte interactive…">
      <SkeletonMap className="h-[340px] w-full sm:h-[420px]" />
    </SkeletonRegion>
  );
}

const TraceDetailMap = dynamic(() => import('./TraceDetailMap'), {
  ssr: false,
  loading: TraceMapSkeleton,
});

export interface TraceInteractiveRouteProps {
  name: string;
  polyline?: string | null;
  bounds?: [[number, number], [number, number]];
  elevationProfile?: [number, number][];
  photo?: string | null;
  distanceKm?: number;
  elevationM?: number;
  directionLabel?: string | null;
  endpoints?: string | null;
  /** Outbound bearing of the route (degrees), read against the wind. */
  routeBearing?: number | null;
  /**
   * Today's wind over the map (at Blanmont, every 10 km, km per side), or the promise of it the
   * page streams in after the map: the map never waits for the forecast.
   */
  windReading?: Streamed<RouteWindReading>;
  /** Stops of the route (water, food, coffee), drawn on the map. */
  keyPoints?: PlacedKeyPoint[];
}

/**
 * Interactive route cartouche on `/traces/[id]`: combines live Leaflet map (`TraceDetailMap`)
 * with synced bistre `ElevationProfile` and an optional cover-photo tab when both exist,
 * falling back to `TraceArtwork` or a uniform IGN topographic placeholder card so every route
 * sheet renders consistently.
 */
export default function TraceInteractiveRoute({
  name,
  polyline: encoded,
  bounds,
  elevationProfile,
  photo,
  distanceKm,
  elevationM,
  directionLabel,
  endpoints,
  routeBearing = null,
  windReading,
  keyPoints,
}: TraceInteractiveRouteProps): React.ReactElement {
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

  const hasFallbackOnly = !hasPolyline && !hasPhoto && !hasElevation;
  const kmLabel = formatKm(distanceKm);
  const eleLabel = formatMeters(elevationM);
  const factLine = [
    kmLabel && `${kmLabel} km`,
    eleLabel && `${eleLabel} m D+`,
    directionLabel,
    endpoints,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <figure className="overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">
      {hasPolyline && hasPhoto && (
        <div className="flex items-center justify-between border-b border-line bg-paper-2 px-4 py-2 dark:border-night-line dark:bg-night-3">
          <span className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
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
          elevationProfile={hasElevation ? elevationProfile : undefined}
          windReading={windReading}
          routeBearing={routeBearing}
          keyPoints={keyPoints}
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

      {hasFallbackOnly && (
        <div className="relative flex min-h-[260px] aspect-[16/9] w-full flex-col items-center justify-center overflow-hidden bg-paper-2 px-6 py-8 text-center dark:bg-night-3">
          <svg
            aria-hidden="true"
            viewBox="0 0 640 360"
            className="pointer-events-none absolute inset-0 h-full w-full text-bistre/20 dark:text-snow/10"
            fill="none"
          >
            <path d="M-40 280 C 120 210, 260 320, 420 220 S 590 120, 680 180" stroke="currentColor" strokeWidth="1.2" />
            <path d="M-40 230 C 140 160, 280 270, 440 170 S 600 80, 680 130" stroke="currentColor" strokeWidth="1" />
            <path d="M-40 180 C 160 110, 300 220, 460 120 S 610 40, 680 80" stroke="currentColor" strokeWidth="0.9" />
            <circle cx="320" cy="180" r="110" stroke="currentColor" strokeDasharray="4 4" strokeWidth="0.9" />
          </svg>
          <div className="relative z-10 max-w-md space-y-3">
            <span className="inline-flex items-center rounded-full border border-line bg-white px-3 py-1 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2">
              Carte topographique indisponible
            </span>
            <p className="font-semiwide text-base font-extrabold text-ink dark:text-snow">
              {name}
            </p>
            {factLine && (
              <p className="font-narrow text-sm font-semibold tabular-nums text-ink-2 dark:text-snow-2">
                {factLine}
              </p>
            )}
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Aucun fichier GPX public n’est encore attaché à cette fiche (lien privé ou export manquant).
            </p>
          </div>
        </div>
      )}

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
