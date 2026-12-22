/**
 * Editing a line that already exists (a catalogue trace, a GPX file) without redrawing it: handles
 * are set along it, and moving, adding or removing one only replaces the road between its two
 * neighbours. Everything else stays the recorded line. Pure; the caller fetches the new stretch.
 */
import { ascentM, cumulativeM, smoothElevation, type LatLon } from './geo';
import { placeOnLine } from './key-points';

export interface EditableLine {
  points: LatLon[];
  ele: number[] | null;
  /** Climb given by the source (catalogue), null when it is summed from the elevations. */
  ascentM: number | null;
}

/** Metres between two handles when editing starts, and the most handles shown. */
const HANDLE_EVERY_M = 5000;
export const MAX_HANDLES = 40;
const FIRST_HANDLES = 25;

/** Handles (point indices) to start with: both ends and one every 5 km or so. */
export function initialHandles(points: readonly LatLon[]): number[] {
  if (points.length < 2) return points.map((_, i) => i);
  const d = cumulativeM(points);
  const last = points.length - 1;
  const total = d[last];
  const legs = Math.max(1, Math.min(FIRST_HANDLES - 1, Math.round(total / HANDLE_EVERY_M)));
  const out = [0];
  let i = 0;
  for (let n = 1; n < legs; n++) {
    while (i < last && d[i] < (total * n) / legs) i++;
    if (i > out[out.length - 1] && i < last) out.push(i);
  }
  out.push(last);
  return out;
}

/** The handles with one more at the place of the line nearest to `p` (the line does not change). */
export function addHandle(points: readonly LatLon[], handles: readonly number[], p: LatLon): number[] {
  const at = placeOnLine(points, cumulativeM(points), p);
  if (!at || handles.includes(at.index)) return [...handles];
  return [...handles, at.index].sort((a, b) => a - b);
}

/** Nearer than this to a grabbed place, a handle nobody has seen yet gives way to it. */
const GRAB_CLEAR_M = 1000;

/**
 * The line grabbed at `p`, to be pulled elsewhere: the handles with a new one there, and its rank
 * `n`. It always goes between two handles, so pulling the line near its end never moves the end.
 * `handles` null: none is on screen, they are set now, and one that happens to fall beside `p` is
 * dropped, or the road would run to it and come straight back.
 */
export function grabLine(points: readonly LatLon[], handles: readonly number[] | null, p: LatLon): { handles: number[]; n: number } | null {
  const d = cumulativeM(points);
  const at = placeOnLine(points, d, p);
  if (!at || points.length < 2) return null;
  const last = points.length - 1;
  const around = handles ?? initialHandles(points).filter((h) => h === 0 || h === last || Math.abs(d[h] - at.atM) > GRAB_CLEAR_M);
  const n = Math.max(1, Math.min(around.length - 1, around.filter((h) => d[h] <= at.atM).length));
  return { handles: around.toSpliced(n, 0, at.index), n };
}

/** The points the router must join when handle `n` moves to `to`, or goes away (`to` null). */
export function legWaypoints(points: readonly LatLon[], handles: readonly number[], n: number, to: LatLon | null): LatLon[] {
  const prev = n > 0 ? [points[handles[n - 1]]] : [];
  const next = n < handles.length - 1 ? [points[handles[n + 1]]] : [];
  return [...prev, ...(to ? [to] : []), ...next];
}

const climb = (points: readonly LatLon[], ele: readonly number[]): number => ascentM(smoothElevation(cumulativeM(points), ele));

/** Climb of the edited line: the source's figure plus what the edit changed; null to sum it again. */
function climbAfter(before: EditableLine, points: LatLon[], ele: number[] | null): number | null {
  if (before.ascentM === null || !before.ele || !ele) return null;
  return Math.max(0, Math.round(before.ascentM + climb(points, ele) - climb(before.points, before.ele)));
}

/**
 * The line with the road around handle `n` replaced by `leg` (routed through `legWaypoints`).
 * `to` is where the handle went, null when it was removed.
 */
export function replaceLeg(
  line: EditableLine,
  handles: readonly number[],
  n: number,
  leg: { points: LatLon[]; ele: number[] | null },
  to: LatLon | null
): { line: EditableLine; handles: number[] } {
  const from = n > 0 ? handles[n - 1] : -1;
  const until = n < handles.length - 1 ? handles[n + 1] : line.points.length;
  const points = [...line.points.slice(0, from + 1), ...leg.points, ...line.points.slice(until)];
  const ele =
    line.ele && leg.ele && leg.ele.length === leg.points.length
      ? [...line.ele.slice(0, from + 1), ...leg.ele, ...line.ele.slice(until)]
      : null;
  const shift = points.length - line.points.length;
  const out = handles.slice(0, n);
  if (to) {
    // An end handle sits on the end of the new road; the others where the road passes nearest.
    const at =
      n === 0 ? 0 : n === handles.length - 1 ? leg.points.length - 1 : (placeOnLine(leg.points, cumulativeM(leg.points), to)?.index ?? 0);
    out.push(from + 1 + at);
  }
  out.push(...handles.slice(n + 1).map((i) => i + shift));
  return { line: { points, ele, ascentM: climbAfter(line, points, ele) }, handles: out };
}

/** Removing the first or last handle shortens the line to the next one: nothing to route. */
export function trimEnd(line: EditableLine, handles: readonly number[], n: number): { line: EditableLine; handles: number[] } {
  const [from, until] = n === 0 ? [handles[1], line.points.length] : [0, handles[handles.length - 2] + 1];
  const points = line.points.slice(from, until);
  const ele = line.ele ? line.ele.slice(from, until) : null;
  return {
    line: { points, ele, ascentM: climbAfter(line, points, ele) },
    handles: handles.filter((_, i) => i !== n).map((i) => i - from),
  };
}

/**
 * Where a point clicked on a drawn route goes in the list of its waypoints: after the last one the
 * road reaches before it. The waypoints are followed in order, so a loop that crosses itself or
 * comes back by the same road keeps them straight.
 */
export function waypointInsertIndex(points: readonly LatLon[], waypoints: readonly LatLon[], p: LatLon): number {
  if (waypoints.length < 2 || points.length < 2) return waypoints.length;
  const clicked = placeOnLine(points, cumulativeM(points), p);
  if (!clicked) return waypoints.length;
  let from = 0;
  let index = 1;
  for (let w = 1; w < waypoints.length - 1; w++) {
    const rest = points.slice(from);
    const at = placeOnLine(rest, cumulativeM(rest), waypoints[w]);
    from += at?.index ?? 0;
    if (from > clicked.index) break;
    index = w + 1;
  }
  return index;
}
