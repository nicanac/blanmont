import type { WeekendTrace } from './poll-share';

/** Stable key of a weekend trace: its ride and its position in that ride. */
export const traceKey = (t: Pick<WeekendTrace, 'eventId' | 'index'>): string =>
  `${t.eventId}-${t.index}`;

/** "Groupe VTT" and "VTT", "GR1" and "gr1 " compare equal. */
const normalize = (s: string | undefined): string =>
  (s ?? '')
    .trim()
    .toLowerCase()
    .replace(/^(groupe|gr\.)\s+/, '');

/**
 * The trace an admin labelled for a group ("GR1", "GR2− · 85 km", "VTT"), if any.
 * `names` are the group's display names; the label must start with one of them and stop
 * there or at a separator, so "GR1" never matches a trace called "GR10". A trace without
 * a label belongs to no group: the page keeps its own download button.
 */
export function traceForGroup<T extends { label?: string }>(
  traces: readonly T[],
  names: readonly string[]
): T | null {
  const wanted = names.map(normalize).filter(Boolean);
  if (wanted.length === 0) return null;
  return (
    traces.find((t) => {
      const label = normalize(t.label);
      if (!label) return false;
      return wanted.some(
        (name) =>
          label === name || (label.startsWith(name) && !/[a-z0-9]/.test(label.charAt(name.length)))
      );
    }) ?? null
  );
}
