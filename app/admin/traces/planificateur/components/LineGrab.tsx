'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { LatLon } from '@/app/features/planner/lib/geo';

/** Pixels from the route within which the pointer takes hold of it. */
const REACH_PX = 12;

const GRIP = L.divIcon({
  className: 'planner-grip',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  html: '<span class="grid size-6 cursor-grab place-items-center active:cursor-grabbing"><span class="size-3.5 rounded-full border-[3px] border-ink bg-paper dark:border-snow dark:bg-night"></span></span>',
});

export interface Band {
  to: (p: LatLon) => void;
  remove: () => void;
}

/** Dashed lines from a dragged point to its two neighbours: the stretch that will be routed again. */
export function startBand(map: L.Map, prev: LatLon | undefined, next: LatLon | undefined, color: string): Band {
  const band = L.polyline([], { color, weight: 3, dashArray: '2 7', interactive: false }).addTo(map);
  return {
    to: (p) => void band.setLatLngs([prev, p, next].filter((q) => q !== undefined)),
    remove: () => void band.remove(),
  };
}

export interface LineGrabProps {
  line: LatLon[];
  /** Off while a stop is being placed or a stretch routed. */
  enabled: boolean;
  /** What is worth knowing at a place of the route: kilometre, hour, wind. */
  readingAt: (p: LatLon) => string | null;
  /** The numbered points on both sides of a place of the route. */
  neighboursOf: (p: LatLon) => [LatLon | undefined, LatLon | undefined];
  /** The route, held at `from`, must pass at `to`; settles once the new road is there (or refused). */
  onReshape: (from: LatLon, to: LatLon) => Promise<void>;
  onClick: (at: LatLon) => void;
  color: string;
}

/**
 * The route itself as a handle. With a mouse, a grip follows the pointer along it, says what the
 * group meets there, and pulls the route elsewhere when it is dragged. With a finger, a drag goes on
 * moving the map: a tap opens the menu of the route, and its numbered points are the ones to drag.
 */
export function LineGrab({ line, enabled, readingAt, neighboursOf, onReshape, onClick, color }: LineGrabProps): React.ReactElement {
  const map = useMap();
  const route = useRef<L.Polyline | null>(null);
  const band = useRef<Band | null>(null);
  /** From the moment the grip is dragged until its road is there. */
  const held = useRef(false);
  const [at, setAt] = useState<LatLon | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const box = map.getContainer();
    const follow = (e: PointerEvent): void => {
      if (held.current || e.buttons !== 0 || e.pointerType === 'touch') return;
      const over = e.target instanceof Element ? e.target : null;
      // Another marker, an open menu or a control under the pointer comes first.
      const taken = over?.closest('.leaflet-marker-icon:not(.planner-grip), .leaflet-popup, .leaflet-control');
      if (!enabled || taken || !route.current) return setAt(null);
      const pointer = map.mouseEventToLayerPoint(e);
      const near = route.current.closestLayerPoint(pointer);
      if (!near || pointer.distanceTo(near) > REACH_PX) return setAt(null);
      const { lat, lng } = map.layerPointToLatLng(near);
      setAt([lat, lng]);
    };
    const leave = (): void => {
      if (!held.current) setAt(null);
    };
    box.addEventListener('pointermove', follow);
    box.addEventListener('pointerleave', leave);
    return () => {
      box.removeEventListener('pointermove', follow);
      box.removeEventListener('pointerleave', leave);
    };
  }, [map, enabled]);

  useEffect(() => () => band.current?.remove(), []);

  const drag = useMemo(
    () => ({
      dragstart: () => {
        if (!at) return;
        held.current = true;
        setDragging(true);
        band.current = startBand(map, ...neighboursOf(at), color);
      },
      drag: (e: L.LeafletEvent) => {
        const { lat, lng } = (e.target as L.Marker).getLatLng();
        band.current?.to([lat, lng]);
      },
      dragend: (e: L.LeafletEvent) => {
        if (!at) return;
        const { lat, lng } = (e.target as L.Marker).getLatLng();
        setDragging(false);
        void onReshape(at, [lat, lng]).finally(() => {
          band.current?.remove();
          band.current = null;
          held.current = false;
          setAt(null);
        });
      },
      click: () => {
        if (at) onClick(at);
      },
    }),
    [at, map, neighboursOf, color, onReshape, onClick]
  );
  const reading = at && !dragging ? readingAt(at) : null;

  return (
    <>
      {/* An invisible wide line takes the clicks: 4.5 px is too thin for a finger. */}
      <Polyline
        ref={route}
        positions={line}
        bubblingMouseEvents={false}
        pathOptions={{ color, weight: 24, opacity: 0 }}
        eventHandlers={{ click: (e) => onClick([e.latlng.lat, e.latlng.lng]) }}
      />
      {at ? (
        <Marker position={at} icon={GRIP} draggable keyboard={false} zIndexOffset={50} eventHandlers={drag}>
          <Tooltip permanent direction="top" offset={[0, -12]}>
            {dragging ? (
              'Lâchez là où le tracé doit passer'
            ) : (
              <>
                {reading ? <span className="block font-semibold tabular-nums">{reading}</span> : null}
                Faites glisser pour déplacer le tracé
              </>
            )}
          </Tooltip>
        </Marker>
      ) : null}
    </>
  );
}
