/**
 * Group paces as ranges on one km/h axis, for the pace ladder of /le-club.
 * The ranges are read from the printed speeds of PACE_GROUPS (one fact, one place):
 * "25–28 km/h" is a closed range, "> 30 km/h" is open upward, "< 25 km/h" open downward.
 * Terrain groups ("Sentiers", "Chemins & routes") carry no pace and are left out.
 */

export interface PaceRange {
  /** Lower bound in km/h, null when open downward. */
  min: number | null;
  /** Upper bound in km/h, null when open upward. */
  max: number | null;
}

export interface PaceRung<Id extends string = string> extends PaceRange {
  id: Id;
  /** Drawn span on the axis, open ends clamped to the axis edges. */
  from: number;
  to: number;
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const toNumber = (s: string): number => Number(s.replace(',', '.'));

/** Parses a printed pace ("25–28 km/h", "> 30 km/h", "< 25 km/h"); null for a terrain label. */
export function parsePace(speed: string): PaceRange | null {
  if (!/km\/h/i.test(speed)) return null;
  const text = speed.replace(/ /g, ' ');
  const range = text.match(new RegExp(`${NUM}\\s*[–-]\\s*${NUM}`));
  if (range) return { min: toNumber(range[1]), max: toNumber(range[2]) };
  const above = text.match(new RegExp(`(?:>|≥|plus de)\\s*${NUM}`, 'i'));
  if (above) return { min: toNumber(above[1]), max: null };
  const below = text.match(new RegExp(`(?:<|≤|moins de)\\s*${NUM}`, 'i'));
  if (below) return { min: null, max: toNumber(below[1]) };
  return null;
}

/**
 * The axis that holds every range with a margin, on even km/h: open ends get 4 km/h of
 * road past their bound so they read as "and beyond".
 */
export function paceAxis(ranges: ReadonlyArray<PaceRange>, openSpan = 4): { min: number; max: number } {
  const lows = ranges.map((r) => r.min ?? (r.max ?? 0) - openSpan);
  const highs = ranges.map((r) => r.max ?? (r.min ?? 0) + openSpan);
  if (lows.length === 0) return { min: 20, max: 34 };
  const min = Math.floor(Math.min(...lows) / 2) * 2;
  const max = Math.ceil(Math.max(...highs) / 2) * 2;
  return { min, max: max > min ? max : min + 2 };
}

/** The groups with a pace, each with its span on the shared axis. */
export function paceLadder<Id extends string>(
  groups: ReadonlyArray<{ id: Id; speed: string }>
): { axis: { min: number; max: number }; rungs: PaceRung<Id>[] } {
  const parsed = groups.flatMap((g) => {
    const r = parsePace(g.speed);
    return r ? [{ id: g.id, ...r }] : [];
  });
  const axis = paceAxis(parsed);
  return {
    axis,
    rungs: parsed.map((r) => ({ ...r, from: r.min ?? axis.min, to: r.max ?? axis.max })),
  };
}

/** Where two neighbouring groups share a pace, e.g. B and BC between 25 and 27 km/h. */
export function paceOverlaps<Id extends string>(
  rungs: ReadonlyArray<PaceRung<Id>>
): Array<{ a: Id; b: Id; from: number; to: number }> {
  const out: Array<{ a: Id; b: Id; from: number; to: number }> = [];
  for (let i = 0; i < rungs.length; i += 1) {
    for (let j = i + 1; j < rungs.length; j += 1) {
      const from = Math.max(rungs[i].from, rungs[j].from);
      const to = Math.min(rungs[i].to, rungs[j].to);
      if (to > from) out.push({ a: rungs[i].id, b: rungs[j].id, from, to });
    }
  }
  return out;
}

/** Spoken range: "de 25 à 28 km/h", "plus de 30 km/h", "moins de 25 km/h". */
export function paceText(r: PaceRange): string {
  if (r.min != null && r.max != null) return `de ${r.min} à ${r.max} km/h`;
  if (r.min != null) return `plus de ${r.min} km/h`;
  return `moins de ${r.max} km/h`;
}
