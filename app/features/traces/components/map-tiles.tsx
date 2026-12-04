'use client';

import { cn } from '@/app/utils/cn';

/**
 * Base maps shared by the catalogue map and the route sheet map, and the switch that
 * picks one: plain OSM roads or the OpenTopoMap relief.
 */
export type BaseLayer = 'osm' | 'topo';

export const TILE_LAYERS: Record<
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
    label: 'Relief topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://opentopomap.org">OpenTopoMap</a>',
    maxZoom: 17,
  },
};

/** Segmented OSM / relief switch drawn on the map's corner. */
export function TileSwitch({
  value,
  onChange,
}: {
  value: BaseLayer;
  onChange: (layer: BaseLayer) => void;
}): React.ReactElement {
  return (
    <div
      role="group"
      aria-label="Fond de carte"
      className="inline-flex rounded-md border border-line bg-paper/95 p-0.5 shadow-sm dark:border-night-line dark:bg-night-2/95"
    >
      {(Object.keys(TILE_LAYERS) as BaseLayer[]).map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={cn(
            'min-h-8 rounded-sm px-2.5 font-narrow text-legend font-bold uppercase tracking-[0.08em] transition-colors',
            'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand',
            value === key
              ? 'bg-ink text-paper dark:bg-snow dark:text-night'
              : 'text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow'
          )}
        >
          {TILE_LAYERS[key].label}
        </button>
      ))}
    </div>
  );
}
