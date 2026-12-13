'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { TILE_LAYERS, TileSwitch, type BaseLayer } from '@/app/features/traces/components/map-tiles';
import type { LatLon } from '@/app/features/planner/lib/geo';
import type { WindQuarter } from '@/app/features/planner/lib/wind';
import { inkColor, sheetInk } from '@/app/lib/inks';
import { useDarkSheet } from '@/app/hooks/useDarkSheet';
import { QUARTER_STYLE } from './wind-style';

/** One coloured run of the planned line. */
export interface MapRun {
  points: LatLon[];
  quarter: WindQuarter | null;
}

/** One wind arrow on the line: where it sits, where the wind comes from, and its reading. */
export interface MapArrow {
  at: LatLon;
  windFrom: number;
  quarter: WindQuarter;
  label: string;
}

export interface PlannerMapProps {
  /** Where an empty map opens (the Place de la Féchère). */
  home: LatLon;
  waypoints: LatLon[];
  /** False while an imported line is shown: clicks no longer add points. */
  editable: boolean;
  onAdd: (p: LatLon) => void;
  onMove: (index: number, p: LatLon) => void;
  runs: MapRun[];
  arrows: MapArrow[];
  cursor: LatLon | null;
  /** Bumped to frame the whole line (an imported or loaded trace, « Recentrer »). */
  fitSignal: number;
  line: LatLon[];
}

/** Wind arrow in a 24 px disc (same mark as the route sheet): up = north before the rotation. */
const ARROW_PATH = 'M12 5.2 16.6 12.6h-3.1v6.2h-3v-6.2H7.4Z';

function arrowIcon(arrow: MapArrow): L.DivIcon {
  const style = QUARTER_STYLE[arrow.quarter];
  return L.divIcon({
    className: 'planner-wind-mark',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html:
      `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">` +
      `<circle cx="12" cy="12" r="10.25" stroke-width="1.75" class="${style.disc} stroke-paper dark:stroke-night"/>` +
      `<path d="${ARROW_PATH}" transform="rotate(${(arrow.windFrom + 180) % 360} 12 12)" class="${style.arrow}"/>` +
      `</svg>`,
  });
}

function waypointIcon(n: number, last: boolean): L.DivIcon {
  return L.divIcon({
    className: 'planner-waypoint',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html:
      `<span class="grid size-[26px] place-items-center rounded-full border-2 border-paper font-narrow text-xs font-bold tabular-nums text-white ${
        n === 1 ? 'bg-vert' : last ? 'bg-ink' : 'bg-brand'
      } dark:border-night">${n}</span>`,
  });
}

/** Clicks on the map add a point; the cursor says so. */
function ClickToAdd({ enabled, onAdd }: { enabled: boolean; onAdd: (p: LatLon) => void }): null {
  const map = useMapEvents({
    click(e) {
      if (enabled) onAdd([e.latlng.lat, e.latlng.lng]);
    },
  });
  useEffect(() => {
    map.getContainer().style.cursor = enabled ? 'crosshair' : '';
  }, [map, enabled]);
  return null;
}

function FitLine({ line, signal }: { line: LatLon[]; signal: number }): null {
  const map = useMap();
  const last = useRef(signal);
  useEffect(() => {
    if (last.current === signal || line.length < 2) return;
    last.current = signal;
    map.fitBounds(L.latLngBounds(line), { padding: [36, 36] });
  }, [map, line, signal]);
  return null;
}

/**
 * The planner's Leaflet map: OSM or relief base, numbered waypoints (click to add, drag to move),
 * the planned line coloured by the side the wind hits the riders, wind arrows along it and the
 * cursor of the elevation profile.
 */
export default function PlannerMap({
  home,
  waypoints,
  editable,
  onAdd,
  onMove,
  runs,
  arrows,
  cursor,
  fitSignal,
  line,
}: PlannerMapProps): React.ReactElement {
  const [layer, setLayer] = useState<BaseLayer>('osm');
  const dark = useDarkSheet();
  const casing = inkColor(sheetInk('paper', dark));
  const ink = inkColor(sheetInk('ink', dark));
  const routeRed = inkColor('brand-vif');
  const arrowIcons = useMemo(() => arrows.map(arrowIcon), [arrows]);
  const active = TILE_LAYERS[layer];

  return (
    <div className="relative isolate z-0 h-full w-full bg-paper-2 dark:bg-night-3">
      <div className="absolute right-3 top-3 z-[400]">
        <TileSwitch value={layer} onChange={setLayer} />
      </div>
      <MapContainer
        center={home}
        zoom={11}
        scrollWheelZoom
        className="z-0 h-full w-full"
        aria-label="Carte du planificateur. Cliquez pour ajouter un point du parcours ; faites glisser un point numéroté pour le déplacer."
      >
        <TileLayer key={layer} attribution={active.attribution} url={active.url} maxZoom={active.maxZoom} />
        <ClickToAdd enabled={editable} onAdd={onAdd} />
        <FitLine line={line} signal={fitSignal} />

        {line.length > 1 && <Polyline positions={line} pathOptions={{ color: casing, weight: 8, opacity: 0.9 }} interactive={false} />}
        {runs.map((run, i) => (
          <Polyline
            key={`${i}-${run.quarter ?? 'plain'}`}
            positions={run.points}
            interactive={false}
            pathOptions={{
              color: run.quarter ? inkColor(QUARTER_STYLE[run.quarter].ink) : routeRed,
              weight: 4.5,
              opacity: 0.95,
              lineCap: 'butt',
            }}
          />
        ))}

        {arrows.map((arrow, i) => (
          <Marker key={`${i}-${arrow.at[0]}`} position={arrow.at} icon={arrowIcons[i]} keyboard={false} zIndexOffset={-100}>
            <Tooltip direction="top" offset={[0, -12]}>
              {arrow.label}
            </Tooltip>
          </Marker>
        ))}

        {editable &&
          waypoints.map((p, i) => (
            <Marker
              key={`wp-${i}`}
              position={p}
              draggable
              icon={waypointIcon(i + 1, i === waypoints.length - 1 && waypoints.length > 1)}
              title={`Point ${i + 1} : faites glisser pour le déplacer`}
              eventHandlers={{
                dragend: (e) => {
                  const at = (e.target as L.Marker).getLatLng();
                  onMove(i, [at.lat, at.lng]);
                },
              }}
            />
          ))}

        {cursor && (
          <CircleMarker
            center={cursor}
            radius={7}
            interactive={false}
            pathOptions={{ color: casing, weight: 2.5, fillColor: ink, fillOpacity: 1 }}
          />
        )}
      </MapContainer>
    </div>
  );
}
