import type { WeekendTrace } from './poll-share';

/** Stable key of a weekend trace: its ride and its position in that ride. */
export const traceKey = (t: Pick<WeekendTrace, 'eventId' | 'index'>): string =>
  `${t.eventId}-${t.index}`;

/** "Groupe VTT" and "VTT", "GR1" and "gr1 " compare equal, and so do the minus signs −, – and -. */
const normalize = (s: string | undefined): string =>
  (s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/^(groupe|gr\.)\s+/, '');

/**
 * True when `label` is for `name`: the name alone, or the name then a separator
 * ("GR1 · 110 km"). `stop` lists the characters that may not follow the name.
 */
const labelledFor = (label: string, name: string, stop: RegExp = /[a-z0-9]/): boolean =>
  label === name || (label.startsWith(name) && !stop.test(label.charAt(name.length)));

/** The group a variant belongs to: "gr2+" and "gr2-" → "gr2"; null for a group without variant. */
const variantBase = (name: string): string | null => /^(.*[a-z0-9])\s*[+-]$/.exec(name)?.[1] ?? null;

/**
 * The trace an admin labelled for a group ("GR1", "GR2− · 85 km", "VTT"), if any.
 * `names` are the group's display names; the label must start with one of them and stop
 * there or at a separator, so "GR1" never matches a trace called "GR10". A trace without
 * a label belongs to no group: the page keeps its own download button.
 *
 * Without a trace of its own, a group rides the trace of `sameRouteAs` (the names of the group
 * whose route it follows: GR2+ rides GR1's) when given; otherwise a variant group ("GR2−") rides
 * its base group's trace ("GR2", "GR2 · 85 km"), never the other variant's.
 */
export function traceForGroup<T extends { label?: string }>(
  traces: readonly T[],
  names: readonly string[],
  { sameRouteAs }: { sameRouteAs?: readonly string[] } = {}
): T | null {
  const wanted = names.map(normalize).filter(Boolean);
  if (wanted.length === 0) return null;
  const first = (matches: (label: string) => boolean): T | null =>
    traces.find((t) => {
      const label = normalize(t.label);
      return label !== '' && matches(label);
    }) ?? null;

  const own = first((label) => wanted.some((name) => labelledFor(label, name)));
  if (own) return own;

  if (sameRouteAs) {
    const route = sameRouteAs.map(normalize).filter(Boolean);
    return route.length > 0 ? first((label) => route.some((name) => labelledFor(label, name, /[a-z0-9+-]/))) : null;
  }

  const bases = [...new Set(wanted.map(variantBase).filter((b): b is string => b !== null))];
  if (bases.length === 0) return null;
  // "GR2" or "GR2 · 85 km", but not "GR2+" or "GR2−": those belong to the other variant.
  return first((label) => bases.some((base) => labelledFor(label, base, /[a-z0-9+-]/)));
}
