/**
 * Routing between the points clicked on the planner map, through a BRouter server (the public
 * brouter.de by default; `BROUTER_URL` points at another one). Server side only.
 */
import type { LatLon } from './geo';

export interface Route {
  points: LatLon[];
  /** Metres above sea level per point, when the router knows it. */
  ele: number[] | null;
  lengthM: number;
  ascentM: number | null;
}

/** BRouter profiles offered to the planner, with their French label. */
export const ROUTE_PROFILES = [
  { id: 'fastbike', label: 'Route, la plus directe' },
  { id: 'fastbike-lowtraffic', label: 'Route, petites routes calmes' },
  { id: 'trekking', label: 'Cyclotourisme' },
  { id: 'gravel', label: 'Gravel' },
] as const;

export type RouteProfile = (typeof ROUTE_PROFILES)[number]['id'];

export const DEFAULT_PROFILE: RouteProfile = 'fastbike-lowtraffic';

const BROUTER = process.env.BROUTER_URL ?? 'https://brouter.de/brouter';

const BUSY = /watchdog/i;
const BUSY_RETRY_MS = 1200;

/** BRouter explains itself in plain text ("from-position not mapped in existing datafile" …). */
const refusal = async (res: Response): Promise<string> => (await res.text().catch(() => '')).trim().slice(0, 160);

/** Asks BRouter for the line through `waypoints`. Throws a French message the planner shows as is. */
export async function brouterRoute(
  waypoints: readonly LatLon[],
  profile: string = DEFAULT_PROFILE,
  fetcher: typeof fetch = fetch
): Promise<Route> {
  if (waypoints.length < 2) throw new Error('il faut au moins deux points');
  const url = new URL(BROUTER);
  url.searchParams.set('lonlats', waypoints.map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join('|'));
  url.searchParams.set('profile', ROUTE_PROFILES.some((p) => p.id === profile) ? profile : DEFAULT_PROFILE);
  url.searchParams.set('alternativeidx', '0');
  url.searchParams.set('format', 'geojson');
  let res = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
  let why = res.ok ? '' : await refusal(res);
  // The public server drops requests when it is busy (« killed by thread-priority-watchdog »): once more, a moment later.
  if (BUSY.test(why)) {
    await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
    res = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
    why = res.ok ? '' : await refusal(res);
  }
  if (!res.ok) {
    if (BUSY.test(why)) throw new Error('le calculateur d’itinéraire est surchargé, réessayez dans un instant');
    throw new Error(`le calculateur d’itinéraire a refusé ce parcours${why ? ` : ${why}` : ` (${res.status})`}`);
  }
  const feature = ((await res.json()) as { features?: { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> }[] })
    ?.features?.[0];
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) throw new Error('le calculateur d’itinéraire n’a renvoyé aucun tracé');
  const points: LatLon[] = [];
  const ele: number[] = [];
  for (const c of coords as number[][]) {
    if (!Array.isArray(c) || typeof c[0] !== 'number' || typeof c[1] !== 'number') continue;
    points.push([c[1], c[0]]);
    if (typeof c[2] === 'number') ele.push(c[2]);
  }
  const len = Number(feature?.properties?.['track-length']);
  const asc = Number(feature?.properties?.['filtered ascend']);
  return {
    points,
    ele: ele.length === points.length ? ele : null,
    lengthM: Number.isFinite(len) ? len : 0,
    ascentM: Number.isFinite(asc) ? asc : null,
  };
}

/** A link that opens brouter-web on these waypoints, to fine-tune the route by hand. */
export function brouterWebLink(waypoints: readonly LatLon[], profile: string = DEFAULT_PROFILE): string {
  const c = waypoints[Math.floor(waypoints.length / 2)] ?? waypoints[0] ?? [50.6231, 4.6422];
  const lonlats = waypoints.map(([lat, lon]) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(';');
  return `https://brouter.de/brouter-web/#map=12/${c[0].toFixed(4)}/${c[1].toFixed(4)}/standard&lonlats=${lonlats}&profile=${profile}`;
}
