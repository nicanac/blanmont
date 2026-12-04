/**
 * The drawable route of a calendar ride, with its elevation line: the first trace of the ride,
 * from the club catalogue when the trace is linked to it (stored geometry, no fetch), otherwise
 * resolved from its Garmin, Komoot or GPX link. Server only. Never throws.
 *
 * Traces are for members (#252): call it only for pages a guest never sees.
 */
import polylineCodec from '@mapbox/polyline';
import { getTrace } from './firebase/traces';
import { rideTraces, type RideTraceHolder } from './ride-traces';
import { decimate } from './polyline';
import { resolveRouteProfile, type RouteWithProfile } from './trace-route';

/** A catalogue trace as a route: its stored polyline (thinned for a preview) and profile. */
export function catalogueRoute(trace: {
  name?: string;
  distance?: number;
  elevation?: number;
  polyline?: string;
  elevationProfile?: [number, number][];
}): RouteWithProfile | null {
  if (!trace.polyline) return null;
  let points: [number, number][];
  try {
    points = polylineCodec.decode(trace.polyline) as [number, number][];
  } catch {
    return null;
  }
  if (points.length < 2) return null;
  return {
    name: trace.name,
    distanceKm: trace.distance ?? 0,
    elevationM: trace.elevation || undefined,
    polyline: polylineCodec.encode(decimate(points)),
    profile: Array.isArray(trace.elevationProfile) ? decimate(trace.elevationProfile, 96) : [],
  };
}

export async function loadRideRoute(ride: RideTraceHolder | null | undefined): Promise<RouteWithProfile | null> {
  const first = rideTraces(ride)[0];
  if (!first) return null;
  try {
    if (first.traceId) {
      const trace = await getTrace(first.traceId);
      const route = trace ? catalogueRoute(trace) : null;
      if (route) return route;
    }
    return await resolveRouteProfile(first.gpxUrl);
  } catch (err) {
    console.warn('Ride route unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}
