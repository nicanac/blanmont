import type { Trace } from '@/app/types';
import { fold } from '@/app/features/traces/lib/catalogue';
import { isWebPageUrl } from '@/app/lib/urlUtils';

const TYPO_FIXES: ReadonlyArray<[RegExp, string]> = [
  [/\bc\s+te\b/gi, 'Côte'],
  [/\bd\s+part\b/gi, 'départ'],
  [/\bLomgueville\b/gi, 'Longueville'],
  [/\bLIoret\s+demar\b/gi, 'Lloret de Mar'],
  [/\bblamont\b/g, 'Blanmont'],
  [/\bJett\b/g, 'Jette'],
];

/**
 * Cleans up raw GPX filenames, encoding artifacts (`c te` -> `Côte`), duplicate suffixes,
 * and known typos in route titles.
 */
export function cleanTraceTitle(raw: string | null | undefined): string {
  let text = (raw ?? '').trim();
  if (!text) return '';

  // Strip leading timestamp + Komoot/Garmin tour numeric id prefix: e.g. "2025 01 08 2009933350 ..."
  text = text.replace(/^\d{4}[-_\s]\d{2}[-_\s]\d{2}[-_\s]+\d{6,12}[-_\s]+/, '');
  // Replace underscores with spaces
  text = text.replace(/_+/g, ' ');
  // Drop trailing duplicate counter like " (1)" or " (2)"
  text = text.replace(/\s+\(\d+\)$/, '');

  for (const [pattern, replacement] of TYPO_FIXES) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.charAt(0).toLocaleUpperCase('fr-BE') + text.slice(1);
}

/**
 * Groups traces that likely represent duplicates (same normalized title + similar distance within 2 km).
 * Returns groups of 2+ trace IDs sorted with the richest record first (keep candidate).
 */
export function findDuplicateTraceIds(traces: readonly Trace[]): string[][] {
  const buckets = new Map<string, Trace[]>();
  for (const t of traces) {
    const clean = fold(cleanTraceTitle(t.name));
    if (!clean) continue;
    const distBucket = Math.round((Number(t.distance) || 0) / 2);
    const key = `${clean}::${distBucket}`;
    const list = buckets.get(key) ?? [];
    list.push(t);
    buckets.set(key, list);
  }

  const scoreRecord = (t: Trace): number =>
    (t.polyline ? 4 : 0) +
    (t.elevation && t.elevation > 0 ? 2 : 0) +
    (t.photoUrl && !isWebPageUrl(t.photoUrl) ? 2 : 0) +
    (t.description ? 1 : 0);

  return [...buckets.values()]
    .filter((group) => group.length > 1)
    .map((group) => [...group].sort((a, b) => scoreRecord(b) - scoreRecord(a)).map((t) => t.id));
}

/**
 * Computes a safe, non-destructive metadata patch for a stored trace record.
 * Never deletes records; only normalizes titles, clears HTML-page `photoUrl`,
 * rounds noisy floating-point distances, and splits `surface` into `surfaceType` / `roadCondition`.
 */
export function buildTraceCleanupPatch(trace: Trace): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  const cleanedName = cleanTraceTitle(trace.name);
  if (cleanedName && cleanedName !== trace.name) {
    patch.name = cleanedName;
  }

  if (trace.photoUrl && (isWebPageUrl(trace.photoUrl) || /static\.garmincdn\.com/i.test(trace.photoUrl))) {
    patch.photoUrl = '';
  }

  if (typeof trace.distance === 'number' && Number.isFinite(trace.distance)) {
    const rounded = Math.round(trace.distance * 10) / 10;
    if (rounded !== trace.distance && Math.abs(rounded - trace.distance) > 0.001) {
      patch.distance = rounded;
    }
  }

  if (trace.surface && !trace.roadCondition && !trace.surfaceType) {
    const scoreMatch = trace.surface.trim().match(/^([1-7])\s*-/);
    if (scoreMatch) {
      patch.roadCondition = Number(scoreMatch[1]);
      patch.surfaceType = 'route';
    } else {
      const f = fold(trace.surface);
      if (/^(road|route|asphalte?|bitume)$/.test(f)) patch.surfaceType = 'route';
      else if (/^(gravel|gravier)$/.test(f)) patch.surfaceType = 'gravel';
      else if (/^(mtb|vtt|trail)$/.test(f)) patch.surfaceType = 'vtt';
      else if (/^(mixed|mixte)$/.test(f)) patch.surfaceType = 'mixte';
    }
  }

  return patch;
}
