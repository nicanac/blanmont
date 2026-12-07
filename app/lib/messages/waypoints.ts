/**
 * The route drawn through a conversation (docs/messaging.md « Motion »): one waypoint per message,
 * in the gutter on its writer's side. While the same member writes, the route runs straight down
 * the gutter; when the other one answers, it crosses at `turnY` (the gap above their message) with
 * rounded corners, like a road on the map sheet. Pure geometry, no DOM: Thread.tsx measures.
 */

export interface RouteStop {
  /** Centre of the waypoint, in the coordinates of the drawing. */
  x: number;
  y: number;
  /** Height at which the route crosses over to this waypoint's gutter (the gap above its message). */
  turnY: number;
}

/** Corner radius of a crossing, in px. */
export const ROUTE_RADIUS = 6;

const n = (value: number): string => String(Math.round(value * 10) / 10);

/** SVG path data through the stops, in order; empty with fewer than two stops. */
export function routePath(stops: readonly RouteStop[], radius = ROUTE_RADIUS): string {
  if (stops.length < 2) return '';
  const [first] = stops;
  let d = `M${n(first.x)} ${n(first.y)}`;
  for (let i = 1; i < stops.length; i += 1) {
    const from = stops[i - 1];
    const to = stops[i];
    const dx = to.x - from.x;
    if (Math.abs(dx) < 1) {
      d += `V${n(to.y)}`;
      continue;
    }
    // The crossing stays between the two waypoints, and the corners never overlap.
    const span = Math.max(0, to.y - from.y);
    const r = Math.max(0, Math.min(radius, Math.abs(dx) / 2, span / 2));
    const turn = Math.min(Math.max(to.turnY, from.y + r), to.y - r);
    const dir = Math.sign(dx);
    d +=
      `V${n(turn - r)}` +
      `Q${n(from.x)} ${n(turn)} ${n(from.x + dir * r)} ${n(turn)}` +
      `H${n(to.x - dir * r)}` +
      `Q${n(to.x)} ${n(turn)} ${n(to.x)} ${n(turn + r)}` +
      `V${n(to.y)}`;
  }
  return d;
}
