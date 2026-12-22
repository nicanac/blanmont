/**
 * GPX in and out of the route planner (browser side): the track of a file to check against the
 * wind, and the planned line written back as a GPX track.
 */
import { gpxStops, gpxWaypoints } from '@/app/lib/gpx-build';
import type { ParsedGpx } from '@/app/lib/gpx-parse';
import type { LatLon } from './geo';
import { KEY_POINT_KINDS, KEY_POINT_META, KEY_POINT_NAME_MAX, MAX_KEY_POINTS, type KeyPoint } from './key-points';

/** A line imported from a GPX file: its points and, when every point has one, their elevations. */
export interface ImportedLine {
  name: string | null;
  points: LatLon[];
  ele: number[] | null;
}

/** The first track (or route) of a parsed GPX as planner points ([lat, lon]); null without one. */
export function lineFromGpx(parsed: ParsedGpx | null): ImportedLine | null {
  const coords = parsed?.lines.find((l) => l.length >= 2);
  if (!coords) return null;
  const points: LatLon[] = [];
  const ele: number[] = [];
  for (const c of coords) {
    const [lon, lat, e] = c;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    points.push([lat, lon]);
    if (typeof e === 'number' && Number.isFinite(e)) ele.push(e);
  }
  if (points.length < 2) return null;
  return { name: parsed?.name?.trim() || null, points, ele: ele.length === points.length ? ele : null };
}

/**
 * The stops of a GPX file: its waypoints, with the kind read from the symbol or type `toGpx` writes.
 * A file from elsewhere keeps its waypoints as « Autre » unless their symbol says more.
 */
export function keyPointsFromGpx(parsed: ParsedGpx | null, newId: () => string): KeyPoint[] {
  const same = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase();
  return (parsed?.waypoints ?? [])
    .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lon) && Math.abs(w.lat) <= 90 && Math.abs(w.lon) <= 180)
    .slice(0, MAX_KEY_POINTS)
    .map((w) => {
      const kind =
        KEY_POINT_KINDS.find((k) => same(w.type, KEY_POINT_META[k].label)) ??
        KEY_POINT_KINDS.find((k) => same(w.sym, KEY_POINT_META[k].sym)) ??
        'autre';
      return { id: newId(), kind, name: (w.name ?? KEY_POINT_META[kind].name).slice(0, KEY_POINT_NAME_MAX), lat: w.lat, lon: w.lon };
    });
}

const esc = (s: string): string =>
  s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] ?? c);

/** The line as a GPX 1.1 track, with elevations when known and the stops as waypoints. */
export function toGpx(
  name: string,
  points: readonly LatLon[],
  ele?: readonly number[] | null,
  keyPoints?: readonly KeyPoint[]
): string {
  const pts = points
    .map(([lat, lon], i) => {
      const e = ele && typeof ele[i] === 'number' ? `<ele>${ele[i].toFixed(1)}</ele>` : '';
      return `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${e}</trkpt>`;
    })
    .join('\n      ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CC Saint-Martin Blanmont" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name></metadata>${gpxWaypoints(gpxStops(keyPoints))}
  <trk>
    <name>${esc(name)}</name>
    <trkseg>
      ${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

/** A file name for the GPX of `name` ("Boucle des Mazuis 72 km" → "boucle-des-mazuis-72-km.gpx"). */
export function gpxFileName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'parcours'}.gpx`;
}
