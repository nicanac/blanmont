import React from 'react';
import { preload } from 'react-dom';
import { cn } from '@/app/utils/cn';
import { HeartLineMark } from '@/app/components/brand/HeartLineMark';
import { getMapLabels, getRiverLabels } from './territory';

const FULL_LAYERS = [
  'woods',
  'lakes',
  'relief',
  'relief-index',
  'water',
  'road-tertiary',
  'road-secondary',
  'road-primary',
  'road-major',
  'rail',
] as const;

const RELIEF_LAYERS = ['woods', 'relief', 'relief-index', 'water'] as const;

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

/** Mask file of each layer (the `.carte-*` rules in app/globals.css). */
const LAYER_FILE: Record<(typeof FULL_LAYERS)[number], string> = {
  woods: 'woods',
  lakes: 'lakes',
  relief: 'relief',
  'relief-index': 'relief-index',
  water: 'water',
  'road-tertiary': 'roads-tertiary',
  'road-secondary': 'roads-secondary',
  'road-primary': 'roads-primary',
  'road-major': 'roads-major',
  rail: 'rail',
};

/**
 * The sheet is the largest paint of most pages (their LCP, measured on its first layer), but
 * its SVG masks are only found once the stylesheet is parsed. Preloading the first layer puts it
 * in the document head next to the CSS. Only that one: preloading all ten competed with the
 * scripts on a slow link and measured no faster. Masks are fetched in CORS mode, hence
 * `crossOrigin`, so the preload is reused instead of downloaded twice.
 */
function preloadSheet(keys: readonly (typeof FULL_LAYERS)[number][]): void {
  preload(`/carte/${LAYER_FILE[keys[0]]}.svg`, {
    as: 'image',
    crossOrigin: 'anonymous',
    fetchPriority: 'high',
  });
}

interface TerritoryMapProps {
  /**
   * Classes that size and place the 32 km square sheet inside its frame.
   * The frame should define `--sheet` (sheet edge length); Blanmont sits at the sheet centre.
   */
  sheetClassName?: string;
  /** Highest label priority to letter (0 = no lettering). */
  labels?: 0 | 1 | 2 | 3;
  /** Letter smaller villages only from md upward. */
  responsiveLabels?: boolean;
  rivers?: boolean;
  /** Print the sheet outward from the departure point on first paint. */
  develop?: boolean;
  marker?: 'hero' | 'point' | 'none';
  layers?: 'full' | 'relief';
  /** False when the sheet is not the first thing seen (footer, pages that may hide it). */
  preloaded?: boolean;
  className?: string;
  /** Classes of the ink layers only (e.g. `opacity-70` to fade the sheet behind a card while
   *  the lettering keeps its contrast). */
  layersClassName?: string;
  /** Printed on the sheet under the lettering and the departure mark (a route). */
  underlay?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * The club's territory printed as a topographic sheet: real relief (5 m contours),
 * rivers, woods, roads and rail around the Place de la Féchère. Every ink layer is an
 * SVG mask tinted by the map tokens, so the same sheet prints by day and by night.
 */
export default function TerritoryMap({
  sheetClassName = 'w-(--sheet) left-[calc(50%-var(--sheet)/2)] top-[calc(50%-var(--sheet)/2)]',
  labels = 2,
  responsiveLabels = true,
  rivers = true,
  develop = false,
  marker = 'point',
  layers = 'full',
  preloaded = true,
  className,
  layersClassName,
  underlay,
  children,
}: TerritoryMapProps): React.ReactElement {
  const layerKeys = layers === 'full' ? FULL_LAYERS : RELIEF_LAYERS;
  if (preloaded) preloadSheet(layerKeys);
  const lettering = labels > 0 ? getMapLabels(labels as 1 | 2 | 3) : [];
  const riverLabels = rivers && labels > 0 ? getRiverLabels() : [];

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden bg-(--map-paper)',
        className
      )}
      aria-hidden="true"
    >
      <div className={cn('absolute aspect-square', sheetClassName)}>
        <div className={cn('absolute inset-0', develop && 'carte-develop is-developing', layersClassName)}>
          {layerKeys.map((key) => (
            <div key={key} className={`carte-layer carte-${key}`} />
          ))}
        </div>

        {underlay}

        {riverLabels.map((river) => (
          <span
            key={river.name}
            className="map-label absolute left-(--x) top-(--y) -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-legend font-medium italic tracking-[0.16em] text-(--map-water-ink)"
            style={{ '--x': `${river.x}%`, '--y': `${river.y}%` } as CSSVars}
          >
            {river.name}
          </span>
        ))}

        {lettering.map((label) =>
          label.rank === 'town' ? (
            <span
              key={label.name}
              className={cn(
                'map-label absolute left-(--x) top-(--y) -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[12.5px] font-bold uppercase tracking-[0.16em] text-(--map-label)',
                responsiveLabels && label.priority > 1 && 'hidden md:block'
              )}
              style={{ '--x': `${label.x}%`, '--y': `${label.y}%` } as CSSVars}
            >
              {label.name}
            </span>
          ) : (
            <span
              key={label.name}
              className={cn(
                'absolute left-(--x) top-(--y) flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap',
                responsiveLabels && label.priority > 1 && 'hidden md:flex'
              )}
              style={{ '--x': `${label.x}%`, '--y': `${label.y}%` } as CSSVars}
            >
              <span className="-ml-[3px] size-[6px] rounded-full border border-(--map-label) bg-(--map-paper)" />
              <span className="map-label text-legend font-medium tracking-[0.02em] text-(--map-label)">
                {label.name}
              </span>
            </span>
          )
        )}

        {marker !== 'none' && (
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[62%]">
            {marker === 'hero' && (
              <span className="pulse-ring absolute left-1/2 top-[58%] -ml-5 -mt-5 size-10 rounded-full border border-brand-vif" />
            )}
            <HeartLineMark
              className={cn('relative text-brand-vif', marker === 'hero' ? 'size-6' : 'size-4')}
            />
          </span>
        )}

        {children}
      </div>
    </div>
  );
}
