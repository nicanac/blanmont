'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import polylineCodec from '@mapbox/polyline';
import { ArrowsPointingInIcon } from '@heroicons/react/24/outline';
import WindField from '@/app/components/carte/WindField';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';
import { StreamedValue, type Streamed } from '@/app/components/carte/Streamed';
import { decimate } from '@/app/lib/polyline';
import { cn } from '@/app/utils/cn';
import { formatNumber } from '@/app/utils/format';
import { windArrowLabel, windFrom, windHint } from '../lib/wind-reading';
import { WIND_SIDES, type RouteWindReading, type WindArrow } from '../lib/wind-along';
import { inkColor, sheetInk } from '@/app/lib/inks';
import { useDarkSheet } from '@/app/hooks/useDarkSheet';
import { gradeColor, gradeSegments } from '../lib/route-charts';
import { keyPointIconHtml } from '@/app/features/planner/components/KeyPointIcon';
import type { PlacedKeyPoint } from '@/app/features/planner/lib/key-points';
import { TILE_LAYERS, TileSwitch, type BaseLayer } from './map-tiles';

export interface TraceDetailMapProps {
  name: string;
  polyline: string;
  bounds?: [[number, number], [number, number]];
  activePoint?: [number, number] | null;
  /** [distanceKm, elevationM] samples: when present the line is coloured by grade. */
  elevationProfile?: [number, number][];
  /**
   * Today's wind (at Blanmont, every 10 km, km per side), or the promise of it the page streams
   * in: the map is drawn at once and the wind layer, its toggle and its legend land over it.
   */
  windReading?: Streamed<RouteWindReading>;
  /** Outbound bearing of the route, to say whether the wind helps going out or coming home. */
  routeBearing?: number | null;
  /** Stops of the route (water, food, coffee). */
  keyPoints?: PlacedKeyPoint[];
}

function stopIcon({ kind }: PlacedKeyPoint): L.DivIcon {
  const { html, size } = keyPointIconHtml(kind);
  return L.divIcon({ className: 'planner-stop', iconSize: [size, size], iconAnchor: [size / 2, size / 2], html });
}

const NO_WIND: RouteWindReading = { wind: null, arrows: [], shares: null };

/** Something of the wind to draw: the day's wind at Blanmont or at least one arrow. */
function hasWindToShow(reading: RouteWindReading): boolean {
  return Boolean(reading.wind && reading.wind.speed > 0) || reading.arrows.length > 0;
}

/** Wind arrow drawn in a 24 px disc: up = north before the rotation. */
const ARROW_PATH = 'M12 5.2 16.6 12.6h-3.1v6.2h-3v-6.2H7.4Z';

/**
 * Leaflet icon of one wind arrow: a disc in the colour of the side the wind comes from (paper
 * rim, so it reads over a route of the same ink), the arrow pointing where the wind blows.
 */
function windIcon(arrow: WindArrow): L.DivIcon {
  const side = WIND_SIDES.find((s) => s.id === arrow.side) ?? WIND_SIDES[1];
  const towards = (arrow.fromDeg + 180) % 360;
  return L.divIcon({
    className: 'trace-wind-mark',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html:
      `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">` +
      `<circle cx="12" cy="12" r="10.25" stroke-width="1.75" class="${side.disc} stroke-paper dark:stroke-night"/>` +
      `<path d="${ARROW_PATH}" transform="rotate(${towards} 12 12)" class="${side.arrow}"/>` +
      `</svg>`,
  });
}

/** The wind arrows along the route, each with its reading on hover or tap. */
function WindArrows({ arrows }: { arrows: WindArrow[] }): React.ReactElement {
  const icons = useMemo(() => arrows.map(windIcon), [arrows]);
  return (
    <>
      {arrows.map((arrow, i) => (
        <Marker
          key={`${arrow.km}-${arrow.side}`}
          position={[arrow.lat, arrow.lon]}
          icon={icons[i]}
          keyboard={false}
          zIndexOffset={-100}
        >
          <Tooltip direction="top" offset={[0, -12]}>
            {windArrowLabel(arrow)}
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}

/** Class every route stroke carries, so the draw-in can find the SVG paths in order. */
const ROUTE_CLASS = 'trace-route-seg';
const DRAW_MS = 1600;

/**
 * Draws the route in from the start once the map is ready: each stroke (one per grade run)
 * is revealed with a dash offset, in order and at one speed, over 1.6 s. Nothing moves under
 * reduced motion, and a zoom finishes the reveal at once (Leaflet redraws the paths).
 */
function RouteDrawIn({ signature }: { signature: string }): null {
  const map = useMap();

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let animations: Animation[] = [];
    const finish = (): void => animations.forEach((a) => a.finish());
    const raf = window.requestAnimationFrame(() => {
      const paths = Array.from(
        map.getPanes().overlayPane.querySelectorAll<SVGPathElement>(`path.${ROUTE_CLASS}`)
      );
      if (paths.length === 0 || typeof paths[0].animate !== 'function') return;
      const lengths = paths.map((p) => {
        try {
          return p.getTotalLength();
        } catch {
          return 0;
        }
      });
      const total = lengths.reduce((a, b) => a + b, 0);
      if (!(total > 0)) return;
      let delay = 0;
      animations = paths.map((p, i) => {
        const len = lengths[i];
        const duration = Math.max(1, (len / total) * DRAW_MS);
        // Dash values live in the keyframes only: once done, no inline style is left
        // to break the line when Leaflet redraws it at another zoom.
        const anim = p.animate(
          [
            { strokeDasharray: `${len} ${len}`, strokeDashoffset: `${len}` },
            { strokeDasharray: `${len} ${len}`, strokeDashoffset: '0' },
          ],
          { duration, delay, easing: 'linear', fill: 'backwards' }
        );
        delay += duration;
        return anim;
      });
      map.once('zoomstart', finish);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      map.off('zoomstart', finish);
      animations.forEach((a) => a.cancel());
    };
  }, [map, signature]);

  return null;
}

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
 * Interactive IGN-framed Leaflet route map with OSM/OpenTopoMap tile switching, the route
 * coloured by grade and drawn in on load, the day's wind streaming over it (can be hidden),
 * start/finish markers, bounds reset, and synced elevation-hover point.
 */
export default function TraceDetailMap({
  name,
  polyline: encoded,
  bounds,
  activePoint,
  elevationProfile,
  windReading = NO_WIND,
  routeBearing = null,
  keyPoints,
}: TraceDetailMapProps): React.ReactElement {
  const [layer, setLayer] = useState<BaseLayer>('osm');
  const [resetSignal, setResetSignal] = useState(0);
  const [showWind, setShowWind] = useState(true);
  // Marker rims and the finish dot swap ink and paper on the night sheet, like the page.
  const dark = useDarkSheet();
  const ink = inkColor(sheetInk('ink', dark));
  const halo = inkColor(sheetInk('paper', dark));
  const routeRed = inkColor('brand-vif');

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

  const segments = useMemo(
    () => gradeSegments(positions, elevationProfile),
    [positions, elevationProfile]
  );
  const start = positions[0] ?? [50.6231, 4.6422];
  const finish = positions.length > 1 ? positions[positions.length - 1] : null;
  const activeLayer = TILE_LAYERS[layer];

  return (
    <div className="relative isolate z-0 h-[340px] sm:h-[420px] w-full bg-paper-2 dark:bg-night-3">
      <div
        className="absolute left-14 right-3 top-3 z-[400] flex flex-wrap items-center justify-end gap-1.5"
        role="group"
        aria-label="Contrôles de la carte"
      >
        <TileSwitch value={layer} onChange={setLayer} />

        {/* The toggle's place is held while today's forecast is read (same size, no shift). */}
        <StreamedValue value={windReading} fallback={<WindToggleSkeleton />}>
          {(reading) =>
            hasWindToShow(reading) && (
              <button
                type="button"
                onClick={() => setShowWind((v) => !v)}
                aria-pressed={showWind}
                title={showWind ? 'Masquer le vent' : 'Afficher le vent'}
                className={cn(
                  'sheet-reveal inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 font-narrow text-legend font-bold uppercase tracking-[0.08em] shadow-sm transition-colors',
                  showWind
                    ? 'border-hydro bg-hydro text-white'
                    : 'border-line bg-paper/95 text-ink hover:bg-paper-2 dark:border-night-line dark:bg-night-2/95 dark:text-snow dark:hover:bg-night-3'
                )}
              >
                Vent
              </button>
            )
          }
        </StreamedValue>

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

        {segments.length > 0
          ? segments.map((seg, i) => (
              <Polyline
                key={`${i}-${seg.band}`}
                positions={seg.positions}
                pathOptions={{
                  color: gradeColor(seg.band),
                  weight: 4.5,
                  opacity: 0.95,
                  lineCap: 'butt',
                  className: ROUTE_CLASS,
                }}
              />
            ))
          : positions.length > 1 && (
              <Polyline
                positions={positions}
                pathOptions={{
                  color: routeRed,
                  weight: 4,
                  opacity: 0.92,
                  className: ROUTE_CLASS,
                }}
              />
            )}

        {positions.length > 0 && (
          <CircleMarker
            center={start}
            radius={6}
            pathOptions={{
              color: ink,
              weight: 2,
              fillColor: inkColor('vert'),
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
              color: halo,
              weight: 2,
              fillColor: ink,
              fillOpacity: 1,
            }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              Arrivée
            </Tooltip>
          </CircleMarker>
        )}

        {keyPoints?.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lon]} icon={stopIcon(p)} title={p.name}>
            <Tooltip direction="top" offset={[0, -14]}>
              {p.name} · km&nbsp;{formatNumber(Math.round(p.atM / 1000))}
            </Tooltip>
          </Marker>
        ))}

        {activePoint && (
          <CircleMarker
            center={activePoint}
            radius={7}
            pathOptions={{
              color: halo,
              weight: 2.5,
              fillColor: routeRed,
              fillOpacity: 1,
            }}
          />
        )}

        <StreamedValue value={windReading}>
          {(reading) => reading.arrows.length > 0 && showWind && <WindArrows arrows={reading.arrows} />}
        </StreamedValue>

        <BoundsController
          positions={positions}
          bounds={bounds}
          resetSignal={resetSignal}
          encoded={encoded}
        />
        <RouteDrawIn signature={encoded} />
      </MapContainer>

      <StreamedValue value={windReading}>
        {({ wind }) =>
          wind && wind.speed > 0 && showWind && (
            // The streaks start once the route is drawn: one thing moves at a time on load.
            <WindField
              fromDeg={wind.direction}
              speedKmh={wind.speed}
              startDelayMs={DRAW_MS}
              className="z-[300] [--map-wind:var(--color-hydro)]"
            />
          )
        }
      </StreamedValue>

      <StreamedValue value={windReading} fallback={<WindLegendSkeleton />}>
        {(reading) => <WindLegend reading={reading} routeBearing={routeBearing} showWind={showWind} />}
      </StreamedValue>
    </div>
  );
}

/** Legend box of the wind, bottom left: the day's wind, then the kilometres per side. */
const LEGEND_BOX =
  'absolute bottom-7 left-3 z-[400] max-w-[calc(100%-1.5rem)] rounded-md border border-line bg-paper/95 px-2.5 py-1.5 text-xs text-ink-2 shadow-sm dark:border-night-line dark:bg-night-2/95 dark:text-snow-2';

function WindLegend({
  reading: { wind, arrows, shares },
  routeBearing,
  showWind,
}: {
  reading: RouteWindReading;
  routeBearing: number | null;
  showWind: boolean;
}): React.ReactElement | null {
  const hasArrows = arrows.length > 0;
  // The legend's headline: the day's wind at Blanmont, else the first arrow's.
  const headline = wind && wind.speed > 0
    ? { direction: wind.direction, speed: wind.speed }
    : hasArrows
      ? { direction: arrows[0].fromDeg, speed: arrows[0].speedKmh }
      : null;
  if (!headline) return null;
  // Arrows read the wind kilometre by kilometre; without them, the one-line outbound hint.
  const hint = wind && !hasArrows ? windHint(routeBearing, wind.direction) : null;

  return (
    <div className={cn(LEGEND_BOX, 'sheet-reveal')}>
      <p>
        <span className="font-narrow font-bold uppercase tracking-[0.08em] text-hydro dark:text-hydro-soft">
          Vent {windFrom(headline.direction)} · {formatNumber(headline.speed)}&nbsp;km/h
        </span>
        {hint && <span> · {hint}</span>}
      </p>
      {hasArrows && showWind && shares && (
        <ul
          className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-narrow tabular-nums"
          aria-label="Vent sur le parcours, départ 9 h"
        >
          {WIND_SIDES.map((side) => (
            <li key={side.id} className="inline-flex items-center gap-1">
              <span className={cn('size-2.5 rounded-full', side.swatch)} aria-hidden="true" />
              {side.label}&nbsp;: {formatNumber(shares[side.id])}&nbsp;km
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The wind legend while today's forecast is read: same box, its two lines as placeholders. */
function WindLegendSkeleton(): React.ReactElement {
  return (
    <SkeletonRegion label="Chargement du vent du jour…" className={LEGEND_BOX}>
      <SkeletonLine className="w-40 font-narrow" />
      <SkeletonLine className="mt-1 w-52 font-narrow" />
    </SkeletonRegion>
  );
}

/** The « Vent » toggle while the forecast is read: a placeholder of the button's size. */
function WindToggleSkeleton(): React.ReactElement {
  return (
    <span className="sheet-skeleton inline-flex" aria-hidden="true">
      <SkeletonBlock className="h-9 w-[4.25rem] rounded-md border border-line dark:border-night-line" />
    </span>
  );
}
