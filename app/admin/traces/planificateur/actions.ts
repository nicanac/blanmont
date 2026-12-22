'use server';

import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { getTrace, updateTrace } from '@/app/lib/firebase/traces';
import { SavePlannerTraceSchema, safeValidate } from '@/app/lib/validation';
import { elevationFromProfile, type LatLon } from '@/app/features/planner/lib/geo';
import type { KeyPoint } from '@/app/features/planner/lib/key-points';
import { legFromRequest, planFromRequest, type LegResponse, type PlanResponse } from '@/app/features/planner/lib/plan-input';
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

/** The road through two or three points, to replace a stretch of a loaded trace. Traces section only. */
export async function routeLegAction(input: unknown): Promise<LegResponse> {
  await requireSectionAccess('traces');
  return legFromRequest(input);
}

export type SavePlannerTraceResult = { ok: true } | { ok: false; error: string };

/**
 * Saves a catalogue trace back from the planner: its stops and, when the line was edited, the line
 * with its distance, climb and profile. `lineEditedAt` then says that the stored line is the route,
 * whatever GPX file or Garmin course the trace came from. Traces section only.
 */
export async function savePlannerTraceAction(input: unknown): Promise<SavePlannerTraceResult> {
  await requireSectionAccess('traces');
  const checked = safeValidate(SavePlannerTraceSchema, input);
  if (!checked.success) return { ok: false, error: checked.errors.map((e) => e.message).join(' ') };
  const { id, keyPoints, line } = checked.data;
  const trace = await getTrace(id);
  if (!trace) return { ok: false, error: 'Ce parcours n’existe plus dans le catalogue.' };
  const result = await updateTrace(id, {
    keyPoints,
    // The direction typed by an admin stays: an edited stretch does not turn the route round.
    ...(line ? { ...line, direction: trace.direction, lineEditedAt: new Date().toISOString() } : {}),
  });
  return result.success ? { ok: true } : { ok: false, error: 'Le parcours n’a pas pu être enregistré. Réessayez.' };
}

export type PlannerTrace =
  | {
      ok: true;
      name: string;
      polyline: string;
      ele: number[] | null;
      ascentM: number | null;
      distanceKm: number;
      keyPoints: KeyPoint[];
    }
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
    keyPoints: trace.keyPoints ?? [],
  };
}
