/**
 * The route catalogue (/traces) as data: how a stored trace reads in French, how the
 * catalogue filters, counts and sorts, and how that state round-trips through the URL.
 *
 * The stored records come from three sources (the old Notion base, the Strava/Garmin
 * imports and the calendar), so their free-text fields are not uniform: `surface` holds
 * either a road-condition score ("4 - good", "6 - very good -> excellent") or a surface
 * type ("Road"), `direction` mixes "North" and "↗ Nord Ouest", distances may carry
 * 13 decimals and a missing elevation is stored as 0. Everything is normalised here so the
 * components only print.
 */
import type { Trace } from '@/app/types';
import { LABELS as DIRECTION_LABELS, parseDirection, type ParsedDirection } from '@/app/utils/direction';
import { stripSuffix } from '@/app/utils/string.utils';
import { measured } from '@/app/utils/format';

// ─── Text helpers ────────────────────────────────────────────────────────────

/** Lower case, accents removed, separators turned into spaces: the search key. */
export function fold(text: string | null | undefined): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[_\-–—'’/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalise(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('fr-BE') + text.slice(1) : text;
}

/**
 * The route name as printed: version suffix ("#2") dropped, file-name underscores
 * ("stockeu_c_te_de_wanne") turned into spaces, first letter capitalised.
 */
export function traceDisplayName(name: string | null | undefined): string {
  const clean = stripSuffix(name ?? '', '#')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return capitalise(clean) || 'Parcours sans nom';
}

// ─── Surface ─────────────────────────────────────────────────────────────────

export interface SurfaceInfo {
  /** Stable filter key (URL-safe). */
  key: string;
  /** French label. */
  label: string;
  /** Road-condition score 1–7 from the Notion base, null for a surface type. */
  score: number | null;
}

const SCORE_LABELS: Record<number, string> = {
  1: 'Mauvais',
  2: 'Mauvais à moyen',
  3: 'Moyen à bon',
  4: 'Bon',
  5: 'Bon à très bon',
  6: 'Très bon à excellent',
  7: 'Excellent',
};

const SURFACE_TYPES: ReadonlyArray<{ match: RegExp; key: string; label: string }> = [
  { match: /^(road|route|asphalte?|bitume)$/, key: 'route', label: 'Route' },
  { match: /^(gravel|gravier)$/, key: 'gravier', label: 'Gravier' },
  { match: /^(mtb|vtt|trail)$/, key: 'vtt', label: 'VTT' },
  { match: /^(mixed|mixte)$/, key: 'mixte', label: 'Mixte' },
];

/** Reads the stored `surface` text into a French label and a filter key. */
export function parseSurface(surface: string | null | undefined): SurfaceInfo | null {
  const text = surface?.trim();
  if (!text) return null;

  const scored = text.match(/^([1-7])\s*-/);
  if (scored) {
    const score = Number(scored[1]);
    return { key: `etat-${score}`, label: SCORE_LABELS[score], score };
  }

  const folded = fold(text);
  const type = SURFACE_TYPES.find((t) => t.match.test(folded));
  if (type) return { key: type.key, label: type.label, score: null };

  return { key: `autre-${folded.replace(/\s+/g, '-')}`, label: capitalise(text), score: null };
}

// ─── Other fields ────────────────────────────────────────────────────────────

/** Star rating 1–5: the stars of the record, nothing for a route still "To rate". */
export function traceRating(trace: Pick<Trace, 'rating' | 'quality' | 'status'>): number | null {
  const stars = (trace.rating ?? '').match(/⭐/g)?.length ?? 0;
  if (stars > 0) return Math.min(stars, 5);
  if (trace.status === 'To rate') return null;
  const q = measured(trace.quality);
  return q === null ? null : Math.min(Math.round(q), 5);
}

/** Cover picture worth showing: Garmin's generic logo and empty values are dropped. */
export function tracePhoto(photoUrl: string | null | undefined): string | null {
  const url = photoUrl?.trim();
  if (!url) return null;
  if (/static\.garmincdn\.com/i.test(url)) return null;
  return url.startsWith('//') ? `https:${url}` : url;
}

/** "Boucle au départ de Blanmont", "De Blanmont à Namur" or null. */
export function traceEndpoints(start?: string | null, end?: string | null): string | null {
  const from = start?.trim();
  const to = end?.trim();
  if (from && (!to || fold(from) === fold(to))) return `Boucle au départ de ${capitalise(from)}`;
  if (from && to) return `De ${capitalise(from)} à ${capitalise(to)}`;
  if (to) return `Arrivée à ${capitalise(to)}`;
  return null;
}

function timestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

// ─── Bands ───────────────────────────────────────────────────────────────────

export const DISTANCE_BANDS = [
  { id: 'court', label: 'Moins de 80 km', min: 0, max: 80 },
  { id: 'moyen', label: '80–120 km', min: 80, max: 120 },
  { id: 'long', label: '120–160 km', min: 120, max: 160 },
  { id: 'tres-long', label: 'Plus de 160 km', min: 160, max: Number.POSITIVE_INFINITY },
] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number]['id'];

export const CLIMB_BANDS = [
  { id: 'roulant', label: 'Roulant', hint: 'moins de 800 m D+', min: 0, max: 800 },
  { id: 'vallonne', label: 'Vallonné', hint: '800–1 500 m D+', min: 800, max: 1500 },
  { id: 'montagneux', label: 'Montagneux', hint: 'plus de 1 500 m D+', min: 1500, max: Number.POSITIVE_INFINITY },
] as const;
export type ClimbBand = (typeof CLIMB_BANDS)[number]['id'];

type Band = { id: string; min: number; max: number };
function bandOf<B extends Band>(bands: readonly B[], value: number | null): B['id'] | null {
  if (value === null) return null;
  return bands.find((b) => value >= b.min && value < b.max)?.id ?? null;
}

/** Compass points in reading order (clockwise from north). */
export const DIRECTION_ORDER: ReadonlyArray<ParsedDirection['code']> = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

// ─── Entries ─────────────────────────────────────────────────────────────────

export interface CatalogueEntry {
  trace: Trace;
  name: string;
  endpoints: string | null;
  startKey: string | null;
  startLabel: string | null;
  distance: number | null;
  elevation: number | null;
  distanceBand: DistanceBand | null;
  climbBand: ClimbBand | null;
  direction: ParsedDirection | null;
  surface: SurfaceInfo | null;
  rating: number | null;
  photo: string | null;
  addedAt: number | null;
  riddenAt: number | null;
  haystack: string;
}

/** Normalises every stored trace once; components and filters read entries only. */
export function buildEntries(traces: Trace[]): CatalogueEntry[] {
  return traces.map((trace) => {
    const distance = measured(trace.distance);
    const elevation = measured(trace.elevation);
    const direction = parseDirection(trace.direction);
    const surface = parseSurface(trace.surface);
    const name = traceDisplayName(trace.name);
    const start = trace.start?.trim() || null;
    const endpoints = traceEndpoints(trace.start, trace.end);
    return {
      trace,
      name,
      endpoints,
      startKey: start ? fold(start) : null,
      startLabel: start ? capitalise(start) : null,
      distance,
      elevation,
      distanceBand: bandOf(DISTANCE_BANDS, distance),
      climbBand: bandOf(CLIMB_BANDS, elevation),
      direction,
      surface,
      rating: traceRating(trace),
      photo: tracePhoto(trace.photoUrl),
      addedAt: timestamp(trace.createdAt),
      riddenAt: timestamp(trace.lastDone),
      haystack: fold(
        [name, trace.name, trace.start, trace.end, trace.description, direction?.label, surface?.label]
          .filter(Boolean)
          .join(' ')
      ),
    };
  });
}

// ─── Filters ─────────────────────────────────────────────────────────────────

export interface CatalogueFilters {
  query: string;
  distance: DistanceBand[];
  climb: ClimbBand[];
  starts: string[];
  directions: ParsedDirection['code'][];
  surfaces: string[];
}

export type FacetKey = 'distance' | 'climb' | 'starts' | 'directions' | 'surfaces';

export const EMPTY_FILTERS: CatalogueFilters = {
  query: '',
  distance: [],
  climb: [],
  starts: [],
  directions: [],
  surfaces: [],
};

export function activeFilterCount(filters: CatalogueFilters): number {
  return (
    (filters.query.trim() ? 1 : 0) +
    filters.distance.length +
    filters.climb.length +
    filters.starts.length +
    filters.directions.length +
    filters.surfaces.length
  );
}

function inFacet<T>(selected: readonly T[], value: T | null): boolean {
  return selected.length === 0 || (value !== null && selected.includes(value));
}

/** One facet is OR, facets combine with AND; `except` skips one facet (for its counts). */
export function matchesFilters(entry: CatalogueEntry, filters: CatalogueFilters, except?: FacetKey): boolean {
  const words = fold(filters.query).split(' ').filter(Boolean);
  if (words.length && !words.every((w) => entry.haystack.includes(w))) return false;
  if (except !== 'distance' && !inFacet(filters.distance, entry.distanceBand)) return false;
  if (except !== 'climb' && !inFacet(filters.climb, entry.climbBand)) return false;
  if (except !== 'starts' && !inFacet(filters.starts, entry.startKey)) return false;
  if (except !== 'directions' && !inFacet(filters.directions, entry.direction?.code ?? null)) return false;
  if (except !== 'surfaces' && !inFacet(filters.surfaces, entry.surface?.key ?? null)) return false;
  return true;
}

export function filterEntries(entries: CatalogueEntry[], filters: CatalogueFilters): CatalogueEntry[] {
  return entries.filter((e) => matchesFilters(e, filters));
}

export type FacetCounts = Record<FacetKey, Record<string, number>>;

/** How many routes each option would show, given every other active filter. */
export function facetCounts(entries: CatalogueEntry[], filters: CatalogueFilters): FacetCounts {
  const count = (facet: FacetKey, keyOf: (e: CatalogueEntry) => string | null | undefined): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const e of entries) {
      if (!matchesFilters(e, filters, facet)) continue;
      const key = keyOf(e);
      if (key) out[key] = (out[key] ?? 0) + 1;
    }
    return out;
  };
  return {
    distance: count('distance', (e) => e.distanceBand),
    climb: count('climb', (e) => e.climbBand),
    starts: count('starts', (e) => e.startKey),
    directions: count('directions', (e) => e.direction?.code),
    surfaces: count('surfaces', (e) => e.surface?.key),
  };
}

export interface FacetOption {
  value: string;
  label: string;
}

/** Departure places, most used first; surfaces, best road first, types after. */
export function facetOptions(entries: CatalogueEntry[]): { starts: FacetOption[]; surfaces: FacetOption[] } {
  const starts = new Map<string, { label: string; n: number }>();
  const surfaces = new Map<string, SurfaceInfo>();
  for (const e of entries) {
    if (e.startKey && e.startLabel) {
      const s = starts.get(e.startKey);
      starts.set(e.startKey, { label: s?.label ?? e.startLabel, n: (s?.n ?? 0) + 1 });
    }
    if (e.surface) surfaces.set(e.surface.key, e.surface);
  }
  return {
    starts: [...starts.entries()]
      .sort((a, b) => b[1].n - a[1].n || a[1].label.localeCompare(b[1].label, 'fr'))
      .map(([value, s]) => ({ value, label: s.label })),
    surfaces: [...surfaces.values()]
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.label.localeCompare(b.label, 'fr'))
      .map((s) => ({ value: s.key, label: s.label })),
  };
}

// ─── Sorting ─────────────────────────────────────────────────────────────────

export const SORT_OPTIONS = [
  { id: 'note', label: 'Les mieux notés' },
  { id: 'recents', label: 'Ajoutés récemment' },
  { id: 'roules', label: 'Roulés récemment' },
  { id: 'distance-asc', label: 'Distance croissante' },
  { id: 'distance-desc', label: 'Distance décroissante' },
  { id: 'denivele-desc', label: 'Dénivelé décroissant' },
  { id: 'nom', label: 'Nom (A–Z)' },
] as const;
export type CatalogueSort = (typeof SORT_OPTIONS)[number]['id'];
export const DEFAULT_SORT: CatalogueSort = 'note';

/** Missing values always sink to the bottom, whatever the direction. */
function byNumber(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * dir;
}

export function sortEntries(entries: CatalogueEntry[], sort: CatalogueSort): CatalogueEntry[] {
  const byName = (a: CatalogueEntry, b: CatalogueEntry): number => a.name.localeCompare(b.name, 'fr');
  const compare: Record<CatalogueSort, (a: CatalogueEntry, b: CatalogueEntry) => number> = {
    note: (a, b) => byNumber(a.rating, b.rating, -1) || byNumber(a.riddenAt, b.riddenAt, -1) || byName(a, b),
    recents: (a, b) => byNumber(a.addedAt, b.addedAt, -1) || byName(a, b),
    roules: (a, b) => byNumber(a.riddenAt, b.riddenAt, -1) || byName(a, b),
    'distance-asc': (a, b) => byNumber(a.distance, b.distance, 1) || byName(a, b),
    'distance-desc': (a, b) => byNumber(a.distance, b.distance, -1) || byName(a, b),
    'denivele-desc': (a, b) => byNumber(a.elevation, b.elevation, -1) || byName(a, b),
    nom: byName,
  };
  return [...entries].sort(compare[sort]);
}

// ─── URL state ───────────────────────────────────────────────────────────────

export type CatalogueView = 'grille' | 'liste';

export interface CatalogueState {
  filters: CatalogueFilters;
  sort: CatalogueSort;
  view: CatalogueView;
}

export const DEFAULT_STATE: CatalogueState = { filters: EMPTY_FILTERS, sort: DEFAULT_SORT, view: 'grille' };

function pick<T extends string>(values: string[], allowed: readonly T[]): T[] {
  return [...new Set(values.filter((v): v is T => (allowed as readonly string[]).includes(v)))];
}

/** Reads `?q=…&distance=long&depart=blanmont&tri=distance-asc&vue=liste`; unknown values are ignored. */
export function parseCatalogueParams(params: URLSearchParams): CatalogueState {
  const sort = params.get('tri');
  const view = params.get('vue');
  return {
    filters: {
      query: (params.get('q') ?? '').slice(0, 80),
      distance: pick(params.getAll('distance'), DISTANCE_BANDS.map((b) => b.id)),
      climb: pick(params.getAll('denivele'), CLIMB_BANDS.map((b) => b.id)),
      starts: [...new Set(params.getAll('depart').map(fold).filter(Boolean))],
      directions: pick(params.getAll('direction'), DIRECTION_ORDER),
      surfaces: [...new Set(params.getAll('revetement').filter((v) => /^[a-z0-9-]{1,40}$/.test(v)))],
    },
    sort: SORT_OPTIONS.some((o) => o.id === sort) ? (sort as CatalogueSort) : DEFAULT_SORT,
    view: view === 'liste' ? 'liste' : 'grille',
  };
}

/** The inverse of `parseCatalogueParams`; default values are left out of the URL. */
export function serializeCatalogueParams(state: CatalogueState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = state;
  if (filters.query.trim()) params.set('q', filters.query.trim());
  filters.distance.forEach((v) => params.append('distance', v));
  filters.climb.forEach((v) => params.append('denivele', v));
  filters.starts.forEach((v) => params.append('depart', v));
  filters.directions.forEach((v) => params.append('direction', v));
  filters.surfaces.forEach((v) => params.append('revetement', v));
  if (state.sort !== DEFAULT_SORT) params.set('tri', state.sort);
  if (state.view !== 'grille') params.set('vue', state.view);
  return params;
}

// ─── Active filter chips ─────────────────────────────────────────────────────

export interface ActiveChip {
  facet: FacetKey | 'query';
  value: string;
  label: string;
}

export function directionLabel(code: ParsedDirection['code']): string {
  return DIRECTION_LABELS[code];
}

/** Removable chips for every active filter, labelled in French. */
export function activeChips(
  filters: CatalogueFilters,
  options: { starts: FacetOption[]; surfaces: FacetOption[] }
): ActiveChip[] {
  const labelOf = (list: FacetOption[], value: string): string => list.find((o) => o.value === value)?.label ?? value;
  return [
    ...(filters.query.trim() ? [{ facet: 'query' as const, value: filters.query, label: `« ${filters.query.trim()} »` }] : []),
    ...filters.distance.map((v) => ({
      facet: 'distance' as const,
      value: v,
      label: DISTANCE_BANDS.find((b) => b.id === v)?.label ?? v,
    })),
    ...filters.climb.map((v) => ({
      facet: 'climb' as const,
      value: v,
      label: CLIMB_BANDS.find((b) => b.id === v)?.label ?? v,
    })),
    ...filters.starts.map((v) => ({ facet: 'starts' as const, value: v, label: `Départ ${labelOf(options.starts, v)}` })),
    ...filters.directions.map((v) => ({ facet: 'directions' as const, value: v, label: `Cap ${directionLabel(v)}` })),
    ...filters.surfaces.map((v) => ({ facet: 'surfaces' as const, value: v, label: labelOf(options.surfaces, v) })),
  ];
}

/** Toggles one value of a multi-value facet. */
export function toggleFacet(filters: CatalogueFilters, facet: FacetKey, value: string): CatalogueFilters {
  const current = filters[facet] as string[];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  return { ...filters, [facet]: next };
}

/** Removes one chip (a facet value or the search text). */
export function removeChip(filters: CatalogueFilters, chip: ActiveChip): CatalogueFilters {
  if (chip.facet === 'query') return { ...filters, query: '' };
  return toggleFacet(filters, chip.facet, chip.value);
}

// ─── Summary ─────────────────────────────────────────────────────────────────

export interface CatalogueSummary {
  count: number;
  minKm: number | null;
  maxKm: number | null;
  startCount: number;
}

export function catalogueSummary(entries: CatalogueEntry[]): CatalogueSummary {
  const kms = entries.map((e) => e.distance).filter((d): d is number => d !== null);
  return {
    count: entries.length,
    minKm: kms.length ? Math.min(...kms) : null,
    maxKm: kms.length ? Math.max(...kms) : null,
    startCount: new Set(entries.map((e) => e.startKey).filter(Boolean)).size,
  };
}

// ─── Route sheet links ───────────────────────────────────────────────────────

export interface MapLink {
  href: string;
  /** Verb-first French label naming the service: « Voir sur Komoot ». */
  label: string;
}

const MAP_SERVICES: ReadonlyArray<{ match: RegExp; name: string }> = [
  { match: /(^|\.)komoot\./i, name: 'Komoot' },
  { match: /(^|\.)strava\.com$/i, name: 'Strava' },
  { match: /(^|\.)garmin\.com$/i, name: 'Garmin Connect' },
  { match: /(^|\.)ridewithgps\.com$/i, name: 'Ride with GPS' },
];

/** The route's online map, labelled with its service; null for a missing or non-web URL. */
export function mapLink(url: string | null | undefined): MapLink | null {
  const raw = url?.trim();
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const service = MAP_SERVICES.find((s) => s.match.test(parsed.hostname));
  return { href: parsed.toString(), label: service ? `Voir sur ${service.name}` : 'Voir la carte' };
}
