import type { Trace, TraceCatalogueItem } from '@/app/types';
import { parseSurface } from '@/app/features/traces/lib/catalogue';

/** What the back-office library needs of a trace: no track, no GPX, no photos. */
export interface TraceLibraryRow {
  id: string;
  name: string;
  /** « Blanmont → Namur », empty when neither end is known. */
  route: string;
  distanceKm: number | null;
  elevationM: number | null;
  terrain: string;
  status: TraceLibraryStatus;
  /** Decimated preview polyline (≤ 50 points) for the row thumbnail; absent without a track. */
  polyline?: string;
  /** 32 elevations (m) for the row's profile sparkline; absent without a profile. */
  elevationSpark?: number[];
}

export type TraceLibraryStatus = 'done' | 'todo' | 'rate' | 'progress' | 'archive' | 'unknown';

export const TRACE_STATUS_LABELS: Record<TraceLibraryStatus, string> = {
  done: 'Validé',
  todo: 'À faire',
  rate: 'À évaluer',
  progress: 'En cours',
  archive: 'Archivé',
  unknown: 'Sans statut',
};

const STATUS_BY_VALUE: Record<string, TraceLibraryStatus> = {
  Done: 'done',
  'To Do': 'todo',
  'To rate': 'rate',
  'In Progress': 'progress',
  Archive: 'archive',
};

const TERRAIN_LABELS: Record<NonNullable<Trace['surfaceType']>, string> = {
  route: 'Route',
  gravel: 'Gravier',
  vtt: 'VTT',
  mixte: 'Mixte',
};

/** A positive finite number, else null (old records hold 0 or nothing). */
function measure(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function toTraceLibraryRow(trace: Trace): TraceLibraryRow {
  const start = trace.start?.trim() ?? '';
  const end = trace.end?.trim() ?? '';
  return {
    id: trace.id,
    name: trace.name?.trim() || 'Parcours sans nom',
    route: start && end ? `${start} → ${end}` : start || end,
    distanceKm: measure(trace.distance),
    elevationM: measure(trace.elevation),
    terrain: (trace.surfaceType && TERRAIN_LABELS[trace.surfaceType]) || parseSurface(trace.surface)?.label || '',
    status: STATUS_BY_VALUE[trace.status ?? ''] ?? 'unknown',
  };
}

/** Lower case, no accents: « Écaussinnes » matches « ecaus ». */
export function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Rows whose name, start or end contains every word of the query. */
export function filterTraceRows(rows: readonly TraceLibraryRow[], query: string): TraceLibraryRow[] {
  const words = foldForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const haystack = foldForSearch(`${row.name} ${row.route}`);
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * Adds the catalogue's slim drawing data to a row (the server page has the full trace; the
 * catalogue projection keeps ≤ 50 polyline points and 32 elevations, so the table stays light).
 */
export function withRoutePreview(
  row: TraceLibraryRow,
  item: Pick<TraceCatalogueItem, 'polyline' | 'elevationSpark'>
): TraceLibraryRow {
  return {
    ...row,
    ...(item.polyline ? { polyline: item.polyline } : {}),
    ...(item.elevationSpark && item.elevationSpark.length >= 2 ? { elevationSpark: item.elevationSpark } : {}),
  };
}

/** A profile drawn from its low point, so a flat route reads flat and a climb reads as one. */
export function relativeProfile(values: ReadonlyArray<number>): number[] {
  if (values.length === 0) return [];
  const low = Math.min(...values);
  return values.map((v) => Math.round(v - low));
}
