'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import polylineCodec from '@mapbox/polyline';
import { ArrowDownTrayIcon, ArrowRightIcon, StarIcon } from '@heroicons/react/20/solid';
import { buttonVariants } from '@/app/components/ui/Button';
import { formatKm, formatMeters } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import type { CatalogueEntry } from '../lib/catalogue';

interface PlottedEntry {
  entry: CatalogueEntry;
  positions: [number, number][];
  start: [number, number];
}

const BLANMONT_CENTER: [number, number] = [50.6231, 4.6422];

function FitAllRoutes({ plotted }: { plotted: PlottedEntry[] }): null {
  const map = useMap();
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const pts = plotted.flatMap((p) => (p.positions.length > 0 ? p.positions : [p.start]));
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 13 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 12);
    } else {
      map.setView(BLANMONT_CENTER, 10);
    }
  }, [map, plotted]);

  return null;
}

/**
 * Interactive Brabant Wallon overview map plotting all filtered routes with known geometry
 * or start coordinates, with click-to-inspect selection card.
 */
export default function TraceCatalogueMap({
  entries,
}: {
  entries: CatalogueEntry[];
}): React.ReactElement {
  const plotted = useMemo<PlottedEntry[]>(() => {
    const list: PlottedEntry[] = [];
    for (const entry of entries) {
      let positions: [number, number][] = [];
      if (entry.trace.polyline) {
        try {
          positions = (polylineCodec.decode(entry.trace.polyline) as [number, number][]).filter(
            ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
          );
        } catch {
          positions = [];
        }
      }
      const start = positions[0] ?? entry.startCoords;
      if (!start) continue;
      list.push({ entry, positions, start });
    }
    return list;
  }, [entries]);

  const [selectedId, setSelectedId] = useState<string | null>(
    () => plotted[0]?.entry.trace.id ?? null
  );

  const active = useMemo(
    () => plotted.find((p) => p.entry.trace.id === selectedId) ?? plotted[0] ?? null,
    [plotted, selectedId]
  );

  const initialBounds = useMemo<L.LatLngBoundsExpression | undefined>(() => {
    const pts = plotted.flatMap((p) => (p.positions.length > 0 ? p.positions : [p.start]));
    return pts.length > 1 ? L.latLngBounds(pts) : undefined;
  }, [plotted]);

  const fallbackCenter = plotted.length === 1 ? plotted[0].start : BLANMONT_CENTER;
  const fallbackZoom = plotted.length === 1 ? 12 : 10;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3 dark:text-snow-3">
        <span className="tabular-nums">
          {plotted.length} parcours sur {entries.length} positionné{plotted.length > 1 ? 's' : ''} sur la carte
        </span>
        <span>Cliquez sur un tracé ou un point de départ pour ouvrir sa fiche</span>
      </div>

      <div className="relative h-[460px] sm:h-[540px] w-full overflow-hidden rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night-3">
        <MapContainer
          {...(initialBounds
            ? { bounds: initialBounds, boundsOptions: { padding: [36, 36], maxZoom: 13 } }
            : { center: fallbackCenter, zoom: fallbackZoom })}
          scrollWheelZoom={false}
          className="z-0 h-full w-full"
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {plotted.map((item) => {
            const isSelected = active?.entry.trace.id === item.entry.trace.id;
            return (
              <span key={item.entry.trace.id}>
                {item.positions.length > 1 && (
                  <Polyline
                    positions={item.positions}
                    pathOptions={{
                      color: isSelected ? '#e03e3e' : '#1f6fbf',
                      weight: isSelected ? 4 : 2.5,
                      opacity: isSelected ? 0.95 : 0.65,
                    }}
                    eventHandlers={{
                      click: () => setSelectedId(item.entry.trace.id),
                    }}
                  />
                )}
                <CircleMarker
                  center={item.start}
                  radius={isSelected ? 7 : 5}
                  pathOptions={{
                    color: '#16181b',
                    weight: 1.5,
                    fillColor: isSelected ? '#e03e3e' : '#fbfbf8',
                    fillOpacity: 1,
                  }}
                  eventHandlers={{
                    click: () => setSelectedId(item.entry.trace.id),
                  }}
                />
              </span>
            );
          })}
          <FitAllRoutes plotted={plotted} />
        </MapContainer>
      </div>

      {active ? (
        <div className="flex flex-col justify-between gap-4 rounded-md border border-line bg-white p-4 sm:flex-row sm:items-center dark:border-night-line dark:bg-night-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-semiwide text-base font-extrabold text-ink dark:text-snow">
                {active.entry.name}
              </h3>
              {active.entry.rating !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 px-2 py-0.5 font-narrow text-xs font-bold tabular-nums text-ink dark:bg-night-3 dark:text-snow">
                  <StarIcon className="size-3.5 text-ambre" aria-hidden="true" />
                  {active.entry.rating}
                </span>
              )}
            </div>
            <p className="text-sm text-ink-3 dark:text-snow-3">
              {[
                active.entry.endpoints,
                formatKm(active.entry.distance) && `${formatKm(active.entry.distance)} km`,
                formatMeters(active.entry.elevation) && `${formatMeters(active.entry.elevation)} m D+`,
                active.entry.direction?.label,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="action-row flex flex-wrap items-center gap-2.5 shrink-0">
            {active.entry.hasGpx && (
              <a
                href={`/api/traces/${active.entry.trace.id}/gpx`}
                download
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ArrowDownTrayIcon className="size-4" aria-hidden="true" />
                GPX
              </a>
            )}
            <Link
              href={`/traces/${active.entry.trace.id}`}
              className={cn(buttonVariants({ variant: 'default', size: 'sm' }))}
            >
              Ouvrir la fiche
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-line bg-white p-6 text-center text-sm text-ink-3 dark:border-night-line dark:bg-night-2 dark:text-snow-3">
          Aucun parcours filtré ne possède encore de coordonnées cartographiques.
        </div>
      )}
    </div>
  );
}
