'use client';

import { useEffect, useMemo } from 'react';
import { MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import polylineCodec from '@mapbox/polyline';
import type { Trace } from '@/app/types';
import { inkColor } from '@/app/lib/inks';

const BLANMONT_CENTER: [number, number] = [50.6231, 4.6422];

/** Decoded route geometry of every trace that has one; broken polylines are skipped. */
export function decodeTraceLines(traces: Trace[]): [number, number][][] {
  const lines: [number, number][][] = [];
  for (const t of traces) {
    if (!t.polyline) continue;
    try {
      const pts = (polylineCodec.decode(t.polyline) as [number, number][]).filter(
        ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
      );
      if (pts.length > 1) lines.push(pts);
    } catch {
      // A corrupt polyline only drops that route from the overview.
    }
  }
  return lines;
}

/** Degrees around Blanmont (about 55 km) in which a route starts to count as a club route. */
const CLUB_AREA_DEG: [number, number] = [0.5, 0.78];

/** The lines the map opens on: those that start near the club, or all of them when none does. */
export function linesNearClub(lines: [number, number][][]): [number, number][][] {
  const near = lines.filter(
    ([[lat, lon]]) =>
      Math.abs(lat - BLANMONT_CENTER[0]) < CLUB_AREA_DEG[0] &&
      Math.abs(lon - BLANMONT_CENTER[1]) < CLUB_AREA_DEG[1]
  );
  return near.length > 0 ? near : lines;
}

function FitRoutes({ lines }: { lines: [number, number][][] }): null {
  const map = useMap();
  useEffect(() => {
    const pts = linesNearClub(lines).flat();
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 12 });
  }, [map, lines]);
  return null;
}

/**
 * Every club route printed on one sheet in translucent hydro ink (GPX tracks): roads the
 * catalogue reuses build up darker, so the club's favourite roads stand out on their own.
 */
export default function StatsTracesMap({ traces }: { traces: Trace[] }): React.ReactElement {
  const lines = useMemo(() => decodeTraceLines(traces), [traces]);
  const color = inkColor('hydro');

  return (
    <div className="h-[420px] overflow-hidden rounded-md border border-line dark:border-night-line">
      <MapContainer center={BLANMONT_CENTER} zoom={10} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {lines.map((positions, i) => (
          <Polyline key={i} positions={positions} pathOptions={{ color, weight: 3, opacity: 0.28 }} interactive={false} />
        ))}
        <FitRoutes lines={lines} />
      </MapContainer>
    </div>
  );
}
