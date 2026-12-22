/**
 * Stops the planner proposes along a line: drinking water, food shops and cafés of OpenStreetMap
 * close to it (Overpass, server side), then a choice of them for the ride, well spaced and open when
 * the group rides by. The search depends on the line only; the choice also on the departure, and
 * runs in the browser so a new hour asks nothing again.
 */
import { cumulativeM, haversineM, thinLine, type LatLon } from './geo';
import { placeOnLine, type KeyPointKind, type PlacedKeyPoint } from './key-points';
import { isOpenAt } from './opening-hours';
import { brusselsParts } from './time';

export interface StopCandidate {
  /** OpenStreetMap element ("node/123"). */
  id: string;
  kind: Exclude<KeyPointKind, 'autre'>;
  name: string;
  /** What it is, in French (« Boulangerie »). */
  type: string;
  lat: number;
  lon: number;
  atM: number;
  offM: number;
  /** OpenStreetMap `opening_hours`, when mapped. */
  hours: string | null;
}

export interface StopSuggestion extends StopCandidate {
  /** Open when the group rides by; null when nobody mapped the hours. */
  open: boolean | null;
  /** Part of the short list proposed for this ride. */
  picked: boolean;
}

/** A stop further than this from the line is a detour, not a stop. */
export const STOP_MAX_OFF_M = 350;
const QUERY_POINTS = 180;
const MAX_CANDIDATES = 400;

const DEFAULT_SERVERS =
  'https://overpass.openstreetmap.fr/api/interpreter,https://overpass.private.coffee/api/interpreter,https://overpass-api.de/api/interpreter';
const servers = (): string[] =>
  (process.env.OVERPASS_URLS ?? DEFAULT_SERVERS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** The Overpass request for everything useful along the line. */
export function stopsQuery(points: readonly LatLon[]): string {
  const line = thinLine(points, null, QUERY_POINTS).points;
  // The thinned line cuts corners: search a little wider, the exact distance is checked afterwards.
  const around = `(around:${STOP_MAX_OFF_M + 250},${line.map(([lat, lon]) => `${lat.toFixed(4)},${lon.toFixed(4)}`).join(',')})`;
  return [
    '[out:json][timeout:15];(',
    `nwr["amenity"~"^(drinking_water|water_point|cafe|pub|fuel)$"]${around};`,
    `nwr["drinking_water"="yes"]${around};`,
    `nwr["shop"~"^(bakery|convenience|supermarket|coffee)$"]${around};`,
    `);out tags center ${MAX_CANDIDATES * 4};`,
  ].join('');
}

interface OsmElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

/** Kind and French type of an OpenStreetMap place; null when it is no use to a group of riders. */
function classify(t: Record<string, string>): Pick<StopCandidate, 'kind' | 'type'> | null {
  if (/^(private|no|customers)$/.test(t.access ?? '')) return null;
  if (t.amenity === 'cafe' || t.shop === 'coffee') return { kind: 'cafe', type: 'Café' };
  if (t.amenity === 'pub') return { kind: 'cafe', type: 'Café-bar' };
  if (t.shop === 'bakery') return { kind: 'ravito', type: 'Boulangerie' };
  if (t.shop === 'supermarket') return { kind: 'ravito', type: 'Supermarché' };
  if (t.shop === 'convenience') return { kind: 'ravito', type: 'Épicerie' };
  if (t.amenity === 'fuel') return { kind: 'ravito', type: 'Station-service' };
  if (t.drinking_water === 'no') return null;
  if (t.amenity === 'drinking_water' || t.amenity === 'water_point' || t.drinking_water === 'yes') return { kind: 'eau', type: 'Eau potable' };
  return null;
}

/** The useful places of an Overpass answer, with their kilometre on the line, in riding order. */
export function parseStops(elements: readonly OsmElement[], points: readonly LatLon[]): StopCandidate[] {
  const d = cumulativeM(points);
  const out: StopCandidate[] = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    const what = classify(el.tags ?? {});
    if (typeof lat !== 'number' || typeof lon !== 'number' || !what) continue;
    const at = placeOnLine(points, d, [lat, lon]);
    if (!at || at.offM > STOP_MAX_OFF_M) continue;
    const name = (el.tags?.name ?? el.tags?.brand ?? '').trim().slice(0, 80);
    // A shop mapped twice (its building and its door) is one stop.
    if (out.some((s) => s.kind === what.kind && s.name === (name || what.type) && Math.abs(s.lat - lat) < 0.0006 && Math.abs(s.lon - lon) < 0.0009)) continue;
    out.push({
      id: `${el.type}/${el.id}`,
      ...what,
      name: name || what.type,
      lat,
      lon,
      atM: Math.round(at.atM),
      offM: Math.round(at.offM),
      hours: el.tags?.opening_hours?.trim().slice(0, 300) || null,
    });
  }
  return out.sort((a, b) => a.atM - b.atM).slice(0, MAX_CANDIDATES);
}

/** Answers kept in memory: undoing an edit, or a second admin on the same trace, asks nothing. */
const cache = new Map<string, OsmElement[]>();
const CACHE_MAX = 40;

/** The places along the line, from the first Overpass server that answers. Throws when none does. */
export async function fetchStops(points: readonly LatLon[], fetcher: typeof fetch = fetch): Promise<StopCandidate[]> {
  const query = stopsQuery(points);
  const known = cache.get(query);
  if (known) return parseStops(known, points);
  let lastError: unknown = new Error('no Overpass server');
  for (const url of servers()) {
    try {
      const res = await fetcher(url, {
        method: 'POST',
        // Overpass servers refuse clients that do not name themselves.
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'route-planner/1.0' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      // A busy server answers 200 with an HTML page, or JSON cut short with a remark.
      const json = JSON.parse(await res.text()) as { elements?: OsmElement[]; remark?: string };
      if (!Array.isArray(json.elements) || /error|timed out|out of memory/i.test(json.remark ?? '')) throw new Error('Overpass busy');
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(query, json.elements);
      return parseStops(json.elements, points);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Kilometres where a ride of `km` wants each kind of stop. */
export function stopTargets(km: number): { kind: StopCandidate['kind']; atKm: number }[] {
  if (km < 20) return [];
  const every = (kind: StopCandidate['kind'], step: number): { kind: StopCandidate['kind']; atKm: number }[] => {
    // Evenly spread, none in the last 10 km: home is closer than the stop.
    const n = Math.floor((km - 10) / step);
    return Array.from({ length: n }, (_, i) => ({ kind, atKm: ((i + 1) * km) / (n + 1) }));
  };
  const coffee = km >= 110 ? [0.4, 0.75] : [0.55];
  return [...coffee.map((f) => ({ kind: 'cafe' as const, atKm: km * f })), ...every('eau', 25), ...every('ravito', 40)];
}

/** Two marks this close, of the same kind, are the same place (a stop read back from a GPX has lost its id). */
const SAME_PLACE_M = 60;

/**
 * Every candidate not yet on the route, read at the hour the group rides by, the best one near each
 * target picked. A target the route already has a stop for (`placed`) picks nothing.
 */
export function suggestStops(
  candidates: readonly StopCandidate[],
  ride: { lengthM: number; depart: string; speedKmh: number },
  placed: readonly PlacedKeyPoint[] = []
): StopSuggestion[] {
  const isPlaced = (c: StopCandidate): boolean =>
    placed.some((p) => p.id === c.id || (p.kind === c.kind && haversineM([p.lat, p.lon], [c.lat, c.lon]) <= SAME_PLACE_M));
  const out: StopSuggestion[] = candidates.filter((c) => !isPlaced(c)).map((c) => {
    const { date, hour, minute } = brusselsParts(new Date(Date.parse(ride.depart) + (c.atM / 1000 / ride.speedKmh) * 3_600_000));
    return { ...c, open: isOpenAt(c.hours, new Date(`${date}T12:00:00Z`).getUTCDay(), hour * 60 + minute), picked: false };
  });
  const km = ride.lengthM / 1000;
  const windowKm = Math.max(6, Math.min(15, km * 0.15));
  // In kilometres: how far from the target, then the detour, unknown hours and the least welcoming places.
  const cost = (s: StopSuggestion, atKm: number): number =>
    Math.abs(s.atM / 1000 - atKm) +
    s.offM / 100 +
    (s.kind !== 'eau' && s.open === null ? 4 : 0) +
    (s.type === 'Café-bar' || s.type === 'Station-service' ? 3 : 0);
  const free = [...placed];
  for (const target of stopTargets(km)) {
    // One stop answers one target, not two.
    const has = free.findIndex((p) => p.kind === target.kind && Math.abs(p.atM / 1000 - target.atKm) <= windowKm);
    if (has >= 0) {
      free.splice(has, 1);
      continue;
    }
    const best = out
      .filter((s) => s.kind === target.kind && !s.picked && s.open !== false && Math.abs(s.atM / 1000 - target.atKm) <= windowKm)
      .sort((a, b) => cost(a, target.atKm) - cost(b, target.atKm))[0];
    if (best) best.picked = true;
  }
  return out;
}
