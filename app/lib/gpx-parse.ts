/**
 * GPX parsing and track metrics, with no Node built-in: safe in client components
 * (the add-trace preview) as well as on the server (`gpx-track.ts` re-exports it).
 */
import { DOMParser } from '@xmldom/xmldom';
import { gpx } from '@tmcw/togeojson';

/** A track segment: [lon, lat, ele?] points, GeoJSON order. */
export type TrackLine = number[][];

export interface ParsedGpx {
  lines: TrackLine[];
  /** Name of the first track or route, when the file has one. */
  name?: string;
  /** Waypoints (`<wpt>`) written beside the track; absent when the file has none. */
  waypoints?: GpxWaypoint[];
}

/** A `<wpt>` of a file, as written. */
export interface GpxWaypoint {
  lat: number;
  lon: number;
  name?: string;
  sym?: string;
  type?: string;
}

/** Parses GPX text into its track lines. Returns null when the XML does not parse. */
export function parseGpx(gpxText: string): ParsedGpx | null {
  const doc = new DOMParser().parseFromString(gpxText, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return null;

  const lines: TrackLine[] = [];
  const waypoints: GpxWaypoint[] = [];
  const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  let name: string | undefined;
  gpx(doc).features.forEach((feature) => {
    if (!feature.geometry) return;
    if (feature.geometry.type === 'Point') {
      const [lon, lat] = feature.geometry.coordinates as number[];
      const { name: label, sym, type } = feature.properties ?? {};
      waypoints.push({ lat, lon, name: text(label), sym: text(sym), type: text(type) });
      return;
    }
    if (feature.geometry.type === 'LineString') {
      lines.push(feature.geometry.coordinates as TrackLine);
    } else if (feature.geometry.type === 'MultiLineString') {
      lines.push(...(feature.geometry.coordinates as TrackLine[]));
    } else {
      return;
    }
    const featureName = feature.properties?.name;
    if (!name && typeof featureName === 'string' && featureName.trim()) name = featureName.trim();
  });
  return { lines, name, ...(waypoints.length ? { waypoints } : {}) };
}

/** Great-circle distance in metres between two [lon, lat] points. */
function haversine(c1: number[], c2: number[]): number {
  const R = 6371e3;
  const lat1 = (c1[1] * Math.PI) / 180;
  const lat2 = (c2[1] * Math.PI) / 180;
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180;
  const dLon = ((c2[0] - c1[0]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Total length (metres) and positive elevation gain (metres) of the track lines. */
export function trackStats(lines: readonly TrackLine[]): { distanceM: number; elevationM: number } {
  let distanceM = 0;
  let elevationM = 0;
  lines.forEach((coords) => {
    for (let i = 0; i < coords.length - 1; i++) {
      const p1 = coords[i];
      const p2 = coords[i + 1];
      distanceM += haversine(p1, p2);
      if (p1.length > 2 && p2.length > 2) {
        const diff = p2[2] - p1[2];
        if (diff > 0) elevationM += diff;
      }
    }
  });
  return { distanceM, elevationM };
}

/**
 * Extracts a compact, lightly smoothed elevation profile `[distanceKm, elevationM][]` from
 * track lines. Returns `[]` when the track has fewer than 2 points with finite elevation.
 */
export function extractElevationProfile(
  lines: readonly TrackLine[],
  maxSamples = 150
): [number, number][] {
  const raw: { distKm: number; ele: number }[] = [];
  let cumDistM = 0;

  for (const coords of lines) {
    for (let i = 0; i < coords.length; i++) {
      const p = coords[i];
      if (i > 0) {
        cumDistM += haversine(coords[i - 1], p);
      }
      if (p.length > 2 && typeof p[2] === 'number' && Number.isFinite(p[2])) {
        raw.push({ distKm: cumDistM / 1000, ele: p[2] });
      }
    }
  }

  if (raw.length < 2) return [];

  // Light 3-point moving average to reduce barometric/DEM jitter while keeping endpoints crisp.
  const smoothed = raw.map((pt, i) => {
    if (i === 0 || i === raw.length - 1) return pt;
    const avg = (raw[i - 1].ele + pt.ele + raw[i + 1].ele) / 3;
    return { distKm: pt.distKm, ele: avg };
  });

  const roundPt = (p: { distKm: number; ele: number }): [number, number] => [
    Math.round(p.distKm * 100) / 100,
    Math.round(p.ele),
  ];

  if (smoothed.length <= maxSamples) {
    return smoothed.map(roundPt);
  }

  // Always preserve start, end, global min/max peaks, and evenly spaced intermediate samples.
  const indices = new Set<number>([0, smoothed.length - 1]);
  let minIdx = 0;
  let maxIdx = 0;
  for (let i = 1; i < smoothed.length; i++) {
    if (smoothed[i].ele < smoothed[minIdx].ele) minIdx = i;
    if (smoothed[i].ele > smoothed[maxIdx].ele) maxIdx = i;
  }
  indices.add(minIdx);
  indices.add(maxIdx);

  const step = (smoothed.length - 1) / (maxSamples - 1);
  for (let i = 0; i < maxSamples && indices.size < maxSamples; i++) {
    indices.add(Math.round(i * step));
  }

  return [...indices]
    .sort((a, b) => a - b)
    .slice(0, maxSamples)
    .map((idx) => roundPt(smoothed[idx]));
}

/**
 * Extracts `[lat, lon]` departure coordinates and `[[south, west], [north, east]]` bounds
 * from GeoJSON-ordered track lines (`[lon, lat, ele?]`). Returns null when no valid points exist.
 */
export function extractTrackBounds(lines: readonly TrackLine[]): {
  startCoords: [number, number];
  bounds: [[number, number], [number, number]];
} | null {
  let startCoords: [number, number] | null = null;
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;

  for (const coords of lines) {
    for (const p of coords) {
      const lon = p[0];
      const lat = p[1];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (!startCoords) startCoords = [lat, lon];
      if (lat < south) south = lat;
      if (lat > north) north = lat;
      if (lon < west) west = lon;
      if (lon > east) east = lon;
    }
  }

  if (!startCoords) return null;
  return {
    startCoords,
    bounds: [
      [south, west],
      [north, east],
    ],
  };
}
