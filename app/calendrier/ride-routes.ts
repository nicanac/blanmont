import type { CalendarEvent, TraceCatalogueItem } from '../types';

/** What the ride sheet needs to draw a ride's catalogue route: its name and preview polyline. */
export interface RideRoute {
  name: string;
  polyline: string;
}

/**
 * The catalogue routes the calendar's rides follow, keyed by trace id: only the traces a ride
 * names (`traceId`) and that have a preview polyline, so the page carries a few short strings,
 * not the whole catalogue. Reads the cached public catalogue; no fetch of its own.
 */
export function rideRoutes(
  events: Pick<CalendarEvent, 'traceId'>[],
  catalogue: Pick<TraceCatalogueItem, 'id' | 'name' | 'polyline'>[]
): Record<string, RideRoute> {
  const wanted = new Set(events.map((e) => e.traceId).filter((id): id is string => Boolean(id)));
  const routes: Record<string, RideRoute> = {};
  for (const t of catalogue) {
    const polyline = t.polyline?.trim();
    if (!wanted.has(t.id) || !polyline) continue;
    routes[t.id] = { name: t.name, polyline };
  }
  return routes;
}
