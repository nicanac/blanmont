'use server';

import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { getTrace } from '@/app/lib/firebase/traces';
import { elevationFromProfile, type LatLon } from '@/app/features/planner/lib/geo';
import { planFromRequest, type PlanResponse } from '@/app/features/planner/lib/plan-input';
import polylineCodec from '@mapbox/polyline';

/**
 * Route planner (/admin/traces/planificateur): the line between the clicked points or of an
 * imported track, read against the forecast wind for a departure. Traces section only; reads
 * BRouter and Open-Meteo, writes nothing.
 */
export async function planRouteAction(input: unknown): Promise<PlanResponse> {
  await requireSectionAccess('traces');
  return planFromRequest(input);
}

export type PlannerTrace =
  | { ok: true; name: string; polyline: string; ele: number[] | null; ascentM: number | null; distanceKm: number }
  | { ok: false; error: string };

/** A catalogue trace loaded into the planner: its line and its elevations along it. Traces section only. */
export async function loadPlannerTraceAction(id: unknown): Promise<PlannerTrace> {
  await requireSectionAccess('traces');
  if (typeof id !== 'string' || !id.trim() || id.length > 200 || /[.#$[\]/]/.test(id)) {
    return { ok: false, error: 'Parcours inconnu.' };
  }
  const trace = await getTrace(id);
  if (!trace) return { ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' };
  if (!trace.polyline) return { ok: false, error: 'Ce parcours n’a pas de tracé enregistré.' };
  let points: LatLon[];
  try {
    points = polylineCodec.decode(trace.polyline) as LatLon[];
  } catch {
    return { ok: false, error: 'Le tracé de ce parcours ne se lit pas.' };
  }
  return {
    ok: true,
    name: trace.name,
    polyline: trace.polyline,
    ele: elevationFromProfile(points, trace.elevationProfile)?.map((e) => Math.round(e)) ?? null,
    ascentM: typeof trace.elevation === 'number' && trace.elevation > 0 ? trace.elevation : null,
    distanceKm: trace.distance,
  };
}
