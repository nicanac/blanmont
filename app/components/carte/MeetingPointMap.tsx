import React from 'react';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import TerritoryMap from './TerritoryMap';
import { GeodeticMark } from './GeodeticMark';
import { NorthArrow, ScaleBar } from './ScaleBar';
import { DEPARTURE_POINT } from './territory';

/**
 * The meeting point as a close-up of the club's own sheet: the same territory layers
 * (relief, woods, water, roads) printed at a large scale around the Place de la Féchère,
 * the geodetic mark on the square, a 500 m graphic scale and the north arrow. No tiles, no
 * script: it is server-rendered with the page. An OpenStreetMap link sits under it for
 * directions, so the drawing never has to be a working map.
 *
 * Scale: the 32 km sheet is printed 3200 px wide (100 px per km), about 3 km across the frame.
 */
export function MeetingPointMap({
  className,
  frameClassName = 'h-56 sm:h-64',
}: {
  className?: string;
  /** Height of the framed sheet. */
  frameClassName?: string;
}): React.ReactElement {
  const reading = `Plan du point de rendez-vous : ${DEPARTURE_POINT.name}, ${DEPARTURE_POINT.village}, ${DEPARTURE_POINT.postcode} ${DEPARTURE_POINT.commune} (${DEPARTURE_POINT.coordinates})`;
  return (
    <figure className={cn('[--sheet:3200px]', className)}>
      <div
        role="img"
        aria-label={reading}
        className={cn('neatline relative isolate overflow-hidden', frameClassName)}
      >
        <TerritoryMap labels={0} rivers={false} marker="none" className="-z-10">
          {/* The square, as the sheet's surveyed fixed point. */}
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[62%]">
            <span className="absolute left-1/2 top-1/2 -ml-6 -mt-6 size-12 rounded-full border border-brand-vif/60" />
            <GeodeticMark className="relative size-5 text-brand-vif" />
          </span>
          <span className="absolute left-1/2 top-1/2 ml-5 -translate-y-[85%] whitespace-nowrap">
            <span className="map-label block font-wide text-[13px] font-extrabold uppercase leading-none tracking-[0.12em] text-(--map-label)">
              {DEPARTURE_POINT.village}
            </span>
            <span className="map-label mt-1 block text-micro font-medium italic leading-none text-(--map-label)">
              {DEPARTURE_POINT.name}
            </span>
          </span>
        </TerritoryMap>
        {/* Margin furniture: scale and north, on the sheet's own paper. */}
        <div
          aria-hidden="true"
          className="absolute bottom-2 left-2 flex items-end gap-2 rounded-xs bg-paper/90 px-2 py-1.5 dark:bg-night/90"
        >
          <ScaleBar km={1} widthClassName="w-[calc(var(--sheet)/32)]" label={false} />
          <span className="font-narrow text-micro font-semibold tabular-nums text-ink-2 dark:text-snow-2">
            1 km
          </span>
          <NorthArrow className="h-5 w-3" />
        </div>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-narrow text-xs text-ink-3 dark:text-snow-3">
        <span className="tabular-nums">{DEPARTURE_POINT.coordinates}</span>
        <a
          href={DEPARTURE_POINT.osmUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-brand-strong underline-offset-[0.3em] hover:underline dark:text-brand-soft"
        >
          Itinéraire sur OpenStreetMap
          <span className="sr-only"> (nouvel onglet)</span>
          <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

export default MeetingPointMap;
