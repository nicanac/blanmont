'use client';

import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Polyline, GeoJSON, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { GeoJsonObject } from 'geojson';
import polylineCodec from '@mapbox/polyline';
import { cn } from '@/app/utils/cn';
import { inkColor } from '@/app/lib/inks';

// Fix for default Leaflet marker icons in Next.js
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const NO_POSITIONS: [number, number][] = [];

function FitBounds({
  positions,
  geoJson,
  padding,
}: {
  positions?: [number, number][];
  geoJson?: GeoJsonObject;
  padding: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (geoJson) {
      const layer = L.geoJSON(geoJson);
      map.fitBounds(layer.getBounds(), { padding: [padding, padding] });
    } else if (positions && positions.length > 0) {
      const bounds = L.latLngBounds(positions);
      map.fitBounds(bounds, { padding: [padding, padding] });
    }
  }, [map, positions, geoJson, padding]);

  return null;
}

export interface MapPreviewProps {
  summaryPolyline?: string;
  geoJson?: GeoJsonObject;
  positions?: [number, number][];
  strokeColor?: string;
  strokeWeight?: number;
  className?: string;
  /**
   * false = static preview: no pan, zoom or keyboard focus (no scroll trap on touch),
   * and a tighter fit (quarter-step zoom, 16px padding) since the reader cannot zoom in.
   */
  interactive?: boolean;
}

export default function MapPreview({
  summaryPolyline,
  geoJson,
  positions: initialPositions,
  strokeColor,
  strokeWeight = 4,
  className = '',
  interactive = true,
}: MapPreviewProps) {
  // The route's ink is a token (read once per render), not a hex literal.
  const stroke = strokeColor ?? inkColor('brand-vif');
  const decodedPositions = useMemo(() => {
    if (!summaryPolyline) return null;
    try {
      return polylineCodec.decode(summaryPolyline) as [number, number][];
    } catch (err) {
      console.error('Failed to decode summary polyline:', err);
      return null;
    }
  }, [summaryPolyline]);
  const positions = decodedPositions ?? initialPositions ?? NO_POSITIONS;

  const hasData = geoJson || positions.length > 0;

  if (!hasData) {
    return (
      <div
        className={cn(
          'h-48 bg-paper-2 dark:bg-night-2 text-ink-3 dark:text-snow-3 flex items-center justify-center text-xs font-semibold uppercase tracking-wider rounded-lg',
          className
        )}
      >
        Chargement de la carte...
      </div>
    );
  }

  const center: [number, number] = positions.length > 0 ? positions[0] : [50.6, 4.6];

  return (
    <div className={cn('h-full w-full relative z-0 min-h-[220px]', className)}>
      <MapContainer
        center={center}
        zoom={12}
        scrollWheelZoom={false}
        dragging={interactive}
        touchZoom={interactive}
        doubleClickZoom={interactive}
        boxZoom={interactive}
        keyboard={interactive}
        zoomControl={interactive}
        zoomSnap={interactive ? 1 : 0.25}
        className="h-full w-full rounded-lg z-0"
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {geoJson && (
          <GeoJSON data={geoJson} style={{ color: stroke, weight: strokeWeight }} />
        )}
        {positions.length > 0 && !geoJson && (
          <Polyline positions={positions} color={stroke} weight={strokeWeight} />
        )}
        <FitBounds positions={positions} geoJson={geoJson} padding={interactive ? 30 : 16} />
      </MapContainer>
    </div>
  );
}
