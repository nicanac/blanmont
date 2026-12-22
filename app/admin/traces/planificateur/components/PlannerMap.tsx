'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { TILE_LAYERS, TileSwitch, type BaseLayer } from '@/app/features/traces/components/map-tiles';
import { Button } from '@/app/components/ui/Button';
import { keyPointIconHtml } from '@/app/features/planner/components/KeyPointIcon';
import type { LatLon } from '@/app/features/planner/lib/geo';
import { KEY_POINT_KINDS, KEY_POINT_META, type KeyPointKind, type PlacedKeyPoint } from '@/app/features/planner/lib/key-points';
import type { StopSuggestion } from '@/app/features/planner/lib/stops';
import type { WindQuarter } from '@/app/features/planner/lib/wind';
import { inkColor, sheetInk } from '@/app/lib/inks';
import { useDarkSheet } from '@/app/hooks/useDarkSheet';
import { OpenMark, whereLine } from './KeyPointsPanel';
import { LineGrab, startBand, type Band } from './LineGrab';
import { QUARTER_STYLE } from './wind-style';

/** One coloured run of the planned line. */
export interface MapRun {
  points: LatLon[];
  quarter: WindQuarter | null;
  /** The road is known, its wind not yet: drawn in ink, not in the red of a headwind. */
  pending?: boolean;
}

/** One wind arrow on the line: where it sits and where the wind comes from. */
export interface MapArrow {
  at: LatLon;
  windFrom: number;
  quarter: WindQuarter;
}

export interface PlannerMapProps {
  /** Where an empty map opens (the Place de la Féchère). */
  home: LatLon;
  /** Numbered points on the route: those of a drawn route, or the handles of a loaded one being edited. */
  waypoints: LatLon[];
  /** The numbered points can be moved and removed. */
  editable: boolean;
  /** A click beside the route continues it there (a drawn route only). */
  extendable: boolean;
  onAdd: (p: LatLon) => void;
  /** Settles once the road around the point is there (or refused). */
  onMove: (index: number, p: LatLon) => Promise<void>;
  onRemove: (index: number) => void;
  /** A new point on the route itself, between its neighbours. */
  onInsert: (p: LatLon) => void;
  /** The route, grabbed at `from`, must pass at `to`. */
  onReshape: (from: LatLon, to: LatLon) => Promise<void>;
  /** The route can be grabbed: no stretch is being routed. */
  grabbable: boolean;
  /** The numbered points on both sides of a place of the route. */
  neighboursOf: (p: LatLon) => [LatLon | undefined, LatLon | undefined];
  /** Kilometre, hour and wind at a place of the route. */
  readingAt: (p: LatLon) => string | null;
  /** Kind of key point the next click places, wherever it lands. */
  placing: KeyPointKind | null;
  onPlace: (kind: KeyPointKind, p: LatLon) => void;
  keyPoints: PlacedKeyPoint[];
  onKeyPointMove: (id: string, p: LatLon) => void;
  onKeyPointRemove: (id: string) => void;
  suggestions: StopSuggestion[];
  onAccept: (stop: StopSuggestion) => void;
  hourAt: (atM: number) => string;
  runs: MapRun[];
  arrows: MapArrow[];
  cursor: LatLon | null;
  /** Bumped to frame the whole line (an imported or loaded trace, « Recentrer »). */
  fitSignal: number;
  /** Bumped when an edit settles: a marker dragged for nothing goes back where it was. */
  revision: number;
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

/** One icon object per look: Leaflet rebuilds a marker whose icon changes, which would end a drag in progress. */
const waypointIcons = new Map<string, L.DivIcon>();

function waypointIcon(n: number, last: boolean): L.DivIcon {
  const key = `${n}${last ? '-last' : ''}`;
  const known = waypointIcons.get(key);
  if (known) return known;
  const icon = L.divIcon({
    className: 'planner-waypoint',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html:
      `<span class="grid size-[26px] place-items-center rounded-full border-2 border-paper font-narrow text-xs font-bold tabular-nums text-white ${
        n === 1 ? 'bg-vert' : last ? 'bg-ink' : 'bg-brand'
      } dark:border-night">${n}</span>`,
  });
  waypointIcons.set(key, icon);
  return icon;
}

function stopIcon(kind: KeyPointKind, proposed: boolean): L.DivIcon {
  const { html, size } = keyPointIconHtml(kind, proposed);
  return L.divIcon({ className: 'planner-stop', iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2], html });
}

/** Clicks on the map add a point; the cursor says so. The click that closes a popup only closes it. */
function ClickToAdd({ enabled, onAdd }: { enabled: boolean; onAdd: (p: LatLon) => void }): null {
  const closedAt = useRef(0);
  const map = useMapEvents({
    popupclose() {
      closedAt.current = performance.now();
    },
    click(e) {
      if (enabled && performance.now() - closedAt.current > 60) onAdd([e.latlng.lat, e.latlng.lng]);
    },
  });
  useEffect(() => {
    map.getContainer().style.cursor = enabled ? 'crosshair' : '';
  }, [map, enabled]);
  return null;
}

/** Leaflet only watches the window: full screen and the side panel change the map alone. */
function KeepSize(): null {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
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

/** A numbered point: drag to move, click to remove. */
function Waypoint({
  p,
  n,
  prev,
  next,
  last,
  color,
  onMove,
  onRemove,
}: {
  p: LatLon;
  n: number;
  prev: LatLon | undefined;
  next: LatLon | undefined;
  last: boolean;
  color: string;
  onMove: (p: LatLon) => Promise<void>;
  onRemove: () => void;
}): React.ReactElement {
  const map = useMap();
  const band = useRef<Band | null>(null);
  useEffect(() => () => band.current?.remove(), []);
  return (
    <Marker
      position={p}
      draggable
      icon={waypointIcon(n, last)}
      title={`Point ${n} : faites glisser pour le déplacer, cliquez pour le retirer`}
      eventHandlers={{
        dragstart: () => {
          band.current = startBand(map, prev, next, color);
        },
        drag: (e) => {
          const at = (e.target as L.Marker).getLatLng();
          band.current?.to([at.lat, at.lng]);
        },
        dragend: (e) => {
          const at = (e.target as L.Marker).getLatLng();
          const drawn = band.current;
          void onMove([at.lat, at.lng]).finally(() => drawn?.remove());
        },
      }}
    >
      <Popup offset={[0, -8]}>
        <div className="grid w-44 gap-1.5">
          <p className="font-narrow text-xs font-bold uppercase tracking-wider">Point {n}</p>
          <Button variant="admin-secondary" size="sm" onClick={onRemove}>
            Retirer ce point
          </Button>
        </div>
      </Popup>
    </Marker>
  );
}

/**
 * The planner's Leaflet map: OSM or relief base, numbered points (click to add, drag to move, open
 * to remove), the route itself (drag it to make it pass elsewhere, click it for the menu of what to
 * add there), its stops and the proposed ones, the planned line coloured by the side the wind hits the riders, wind arrows along it and the
 * cursor of the elevation profile.
 */
export default function PlannerMap({
  home,
  waypoints,
  editable,
  extendable,
  onAdd,
  onMove,
  onRemove,
  onInsert,
  onReshape,
  grabbable,
  neighboursOf,
  readingAt,
  placing,
  onPlace,
  keyPoints,
  onKeyPointMove,
  onKeyPointRemove,
  suggestions,
  onAccept,
  hourAt,
  runs,
  arrows,
  cursor,
  fitSignal,
  revision,
  line,
}: PlannerMapProps): React.ReactElement {
  const [layer, setLayer] = useState<BaseLayer>('osm');
  const dark = useDarkSheet();
  const casing = inkColor(sheetInk('paper', dark));
  const ink = inkColor(sheetInk('ink', dark));
  const routeRed = inkColor('brand-vif');
  const arrowIcons = useMemo(() => arrows.map(arrowIcon), [arrows]);
  const active = TILE_LAYERS[layer];
  const icons = useMemo(() => {
    const byKind = (proposed: boolean): Map<KeyPointKind, L.DivIcon> => new Map(KEY_POINT_KINDS.map((k) => [k, stopIcon(k, proposed)]));
    return { placed: byKind(false), proposed: byKind(true) };
  }, []);
  /** Where the route was clicked: the menu « what to add here » opens there. */
  const [menuAt, setMenuAt] = useState<LatLon | null>(null);
  const pick =
    (action: (p: LatLon) => void) =>
    (): void => {
      if (menuAt) action(menuAt);
      setMenuAt(null);
    };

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
        aria-label="Carte du planificateur. Cliquez pour ajouter un point ; faites glisser le tracé ou un point pour le déplacer ; cliquez le tracé pour y insérer un point de passage ou un arrêt."
      >
        <TileLayer key={layer} attribution={active.attribution} url={active.url} maxZoom={active.maxZoom} />
        <ClickToAdd enabled={extendable || placing !== null} onAdd={(p) => (placing ? onPlace(placing, p) : onAdd(p))} />
        <FitLine line={line} signal={fitSignal} />
        <KeepSize />

        {line.length > 1 && <Polyline positions={line} pathOptions={{ color: casing, weight: 8, opacity: 0.9 }} interactive={false} />}
        {runs.map((run, i) => (
          <Polyline
            key={`${i}-${run.quarter ?? 'plain'}`}
            positions={run.points}
            interactive={false}
            pathOptions={{
              color: run.pending ? ink : run.quarter ? inkColor(QUARTER_STYLE[run.quarter].ink) : routeRed,
              weight: 4.5,
              opacity: 0.95,
              lineCap: 'butt',
            }}
          />
        ))}

        {line.length > 1 && (
          <LineGrab
            // An edit settled or given up: the grip lets go.
            key={`grab-${revision}`}
            line={line}
            enabled={grabbable && placing === null && menuAt === null}
            readingAt={readingAt}
            neighboursOf={neighboursOf}
            onReshape={onReshape}
            onClick={(at) => (placing ? onPlace(placing, at) : setMenuAt(at))}
            color={ink}
          />
        )}
        {menuAt && (
          <Popup position={menuAt} eventHandlers={{ remove: () => setMenuAt(null) }}>
            <div className="grid w-52 gap-1.5">
              <p className="text-xs tabular-nums">{readingAt(menuAt)}</p>
              <p className="font-narrow text-xs font-bold uppercase tracking-wider">Ajouter ici</p>
              <Button variant="admin-primary" size="sm" onClick={pick(onInsert)}>
                Point de passage
              </Button>
              {extendable && (
                <Button variant="admin-secondary" size="sm" onClick={pick(onAdd)}>
                  Continuer jusqu’ici
                </Button>
              )}
              {KEY_POINT_KINDS.map((kind) => (
                <Button key={kind} variant="admin-secondary" size="sm" onClick={pick((p) => onPlace(kind, p))}>
                  {KEY_POINT_META[kind].label}
                </Button>
              ))}
            </div>
          </Popup>
        )}

        {/* The route under an arrow stays within reach: its grip tells the wind there. */}
        {arrows.map((arrow, i) => (
          <Marker key={`${i}-${arrow.at[0]}`} position={arrow.at} icon={arrowIcons[i]} interactive={false} keyboard={false} zIndexOffset={-100} />
        ))}

        {editable &&
          waypoints.map((p, i) => (
            <Waypoint
              key={`wp-${revision}-${i}`}
              p={p}
              n={i + 1}
              prev={waypoints[i - 1]}
              next={waypoints[i + 1]}
              last={i === waypoints.length - 1 && waypoints.length > 1}
              color={ink}
              onMove={(to) => onMove(i, to)}
              onRemove={() => onRemove(i)}
            />
          ))}

        {suggestions.map((s) => (
          <Marker key={s.id} position={[s.lat, s.lon]} icon={icons.proposed.get(s.kind)} title={`${s.name} (proposé)`} zIndexOffset={100}>
            <Popup>
              <div className="grid w-52 gap-1.5 text-xs">
                <p className="text-sm font-semibold">{s.name}</p>
                <p className="tabular-nums">{whereLine(s, hourAt)}</p>
                <p>
                  {s.type !== s.name ? `${s.type} ` : ''}
                  <OpenMark stop={s} />
                </p>
                <Button variant="admin-primary" size="sm" onClick={() => onAccept(s)}>
                  Ajouter au parcours
                </Button>
              </div>
            </Popup>
          </Marker>
        ))}

        {keyPoints.map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lon]}
            icon={icons.placed.get(p.kind)}
            draggable
            title={`${p.name} : faites glisser pour le déplacer`}
            zIndexOffset={200}
            eventHandlers={{
              dragend: (e) => {
                const at = (e.target as L.Marker).getLatLng();
                onKeyPointMove(p.id, [at.lat, at.lng]);
              },
            }}
          >
            <Popup>
              <div className="grid w-52 gap-1.5 text-xs">
                <p className="text-sm font-semibold">{p.name}</p>
                <p className="tabular-nums">{whereLine(p, hourAt)}</p>
                <Button variant="admin-secondary" size="sm" onClick={() => onKeyPointRemove(p.id)}>
                  Retirer
                </Button>
              </div>
            </Popup>
          </Marker>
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
