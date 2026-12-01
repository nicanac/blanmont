'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import polylineCodec from '@mapbox/polyline';
import { ArrowsPointingInIcon } from '@heroicons/react/24/outline';
import { decimate } from '@/app/lib/polyline';
import { cn } from '@/app/utils/cn';

type BaseLayer = 'osm' | 'topo';

export interface TraceDetailMapProps {
  name: string;
  polyline: string;
  bounds?: [[number, number], [number, number]];
  activePoint?: [number, number] | null;
}

const TILE_LAYERS: Record<
  BaseLayer,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  osm: {
    label: 'Route OSM',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  topo: {
    label: 'Relief Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://opentopomap.org">OpenTopoMap</a>',
    maxZoom: 17,
  },
};

function BoundsController({
  positions,
  bounds,
  resetSignal,
  encoded,
}: {
  positions: [number, number][];
  bounds?: [[number, number], [number, number]];
  resetSignal: number;
  encoded: string;
}): null {
  const map = useMap();
  const prevEncodedRef = useRef(encoded);
  const prevResetRef = useRef(resetSignal);

  useEffect(() => {
    const encodedChanged = prevEncodedRef.current !== encoded;
    const resetTriggered = prevResetRef.current !== resetSignal;
    prevEncodedRef.current = encoded;
    prevResetRef.current = resetSignal;
    if (!encodedChanged && !resetTriggered) return;

    if (bounds) {
      map.fitBounds(bounds, { padding: [28, 28] });
      return;
    }
    if (positions.length > 1) {
      map.fitBounds(L.latLngBounds(positions), { padding: [28, 28] });
    } else if (positions.length === 1) {
      map.setView(positions[0], 13);
    }
  }, [map, positions, bounds, resetSignal, encoded]);

  return null;
}

/**
 * Interactive IGN-framed Leaflet route map with OSM/OpenTopoMap tile switching,
 * start/finish markers, bounds reset, and synced elevation-hover point.
 */
export default function TraceDetailMap({
  name,
  polyline: encoded,
  bounds,
  activePoint,
}: TraceDetailMapProps): React.ReactElement {
  const [layer, setLayer] = useState<BaseLayer>('osm');
  const [resetSignal, setResetSignal] = useState(0);

  const positions = useMemo<[number, number][]>(() => {
    try {
      const decoded = (polylineCodec.decode(encoded) as [number, number][]).filter(
        ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
      );
      return decimate(decoded, 450);
    } catch {
      return [];
    }
  }, [encoded]);

  const initialBounds = useMemo<L.LatLngBoundsExpression | undefined>(() => {
    if (bounds) return bounds;
    return positions.length > 1 ? L.latLngBounds(positions) : undefined;
  }, [bounds, positions]);

  const start = positions[0] ?? [50.6231, 4.6422];
  const finish = positions.length > 1 ? positions[positions.length - 1] : null;
  const activeLayer = TILE_LAYERS[layer];

  return (
    <div className="relative h-[340px] sm:h-[420px] w-full bg-paper-2 dark:bg-night-3">
      <div
        className="absolute right-3 top-3 z-[400] flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Contrôles de la carte"
      >
        <div className="inline-flex rounded-md border border-line bg-paper/95 p-0.5 shadow-sm dark:border-night-line dark:bg-night-2/95">
          {(['osm', 'topo'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLayer(key)}
              aria-pressed={layer === key}
              className={cn(
                'min-h-8 rounded-sm px-2.5 font-narrow text-legend font-bold uppercase tracking-[0.08em] transition-colors',
                layer === key
                  ? 'bg-ink text-paper dark:bg-snow dark:text-night'
                  : 'text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow'
              )}
            >
              {TILE_LAYERS[key].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setResetSignal((n) => n + 1)}
          title="Recentrer sur le parcours"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-paper/95 px-2.5 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink shadow-sm transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2/95 dark:text-snow dark:hover:bg-night-3"
        >
          <ArrowsPointingInIcon className="size-3.5" aria-hidden="true" />
          Recentrer
        </button>
      </div>

      <MapContainer
        {...(initialBounds
          ? { bounds: initialBounds, boundsOptions: { padding: [28, 28] } }
          : { center: start, zoom: 12 })}
        scrollWheelZoom={false}
        className="z-0 h-full w-full"
        style={{ height: '100%', width: '100%' }}
        aria-label={`Carte interactive du parcours ${name}`}
      >
        <TileLayer
          key={layer}
          attribution={activeLayer.attribution}
          url={activeLayer.url}
          maxZoom={activeLayer.maxZoom}
        />

        {positions.length > 1 && (
          <Polyline
            positions={positions}
            pathOptions={{
              color: '#e03e3e',
              weight: 4,
              opacity: 0.92,
            }}
          />
        )}

        {positions.length > 0 && (
          <CircleMarker
            center={start}
            radius={6}
            pathOptions={{
              color: '#16181b',
              weight: 2,
              fillColor: '#2e7d45',
              fillOpacity: 1,
            }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              Départ
            </Tooltip>
          </CircleMarker>
        )}

        {finish && (
          <CircleMarker
            center={finish}
            radius={5}
            pathOptions={{
              color: '#fbfbf8',
              weight: 2,
              fillColor: '#16181b',
              fillOpacity: 1,
            }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              Arrivée
            </Tooltip>
          </CircleMarker>
        )}

        {activePoint && (
          <CircleMarker
            center={activePoint}
            radius={7}
            pathOptions={{
              color: '#fbfbf8',
              weight: 2.5,
              fillColor: '#e03e3e',
              fillOpacity: 1,
            }}
          />
        )}

        <BoundsController
          positions={positions}
          bounds={bounds}
          resetSignal={resetSignal}
          encoded={encoded}
        />
      </MapContainer>
    </div>
  );
}
