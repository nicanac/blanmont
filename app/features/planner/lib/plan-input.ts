/**
 * The planner's request, checked (Zod) and turned into a plan: the line routed by BRouter between
 * the clicked points, or taken as given (an imported GPX, a catalogue trace), then described for a
 * Brussels departure. Server side; the action only adds the access check.
 */
import polylineCodec from '@mapbox/polyline';
import { z } from 'zod';
import { thinLine, type LatLon } from './geo';
import { buildPlan, CLUB_PACE_KMH, FORECAST_DAYS, type PlanResult } from './plan';
import { brouterRoute, type Route } from './routing';
import { brusselsInstant } from './time';

/** Points kept from an imported line: enough for the wind, light enough for the action. */
export const MAX_LINE_POINTS = 8000;
/** How far back a departure may go (to read how the last ride's wind was), days. */
const PAST_DAYS = 7;

const LatLonSchema = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);

export const PlanRequestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choisissez une date de départ.'),
  time: z.string().regex(/^\d{1,2}:\d{2}$/, 'Choisissez une heure de départ.'),
  speedKmh: z.number().min(10, 'Vitesse entre 10 et 45 km/h.').max(45, 'Vitesse entre 10 et 45 km/h.').optional(),
  line: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('waypoints'),
      waypoints: z.array(LatLonSchema).min(2, 'Placez au moins deux points.').max(40, 'Pas plus de 40 points.'),
      profile: z.string().max(40).optional(),
    }),
    z.object({
      kind: z.literal('polyline'),
      polyline: z.string().min(4).max(600_000),
      ele: z.array(z.number()).max(60_000).nullable().optional(),
      ascentM: z.number().min(0).max(20_000).nullable().optional(),
    }),
  ]),
});

export type PlanRequest = z.infer<typeof PlanRequestSchema>;

export type PlanResponse = { ok: true; plan: PlanResult } | { ok: false; error: string };

export interface PlanDeps {
  fetcher?: typeof fetch;
  now?: Date;
}

/** The line of the request: routed, or decoded and thinned. Throws a French message. */
async function lineOf(line: PlanRequest['line'], fetcher: typeof fetch): Promise<Route> {
  if (line.kind === 'waypoints') {
    try {
      return await brouterRoute(line.waypoints as LatLon[], line.profile, fetcher);
    } catch (e) {
      throw new Error(`Itinéraire impossible : ${e instanceof Error ? e.message : 'le calculateur ne répond pas'}.`);
    }
  }
  let decoded: LatLon[];
  try {
    decoded = (polylineCodec.decode(line.polyline) as LatLon[]).filter(
      ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    );
  } catch {
    throw new Error('Ce tracé ne se lit pas.');
  }
  if (decoded.length < 2) throw new Error('Ce tracé ne contient pas assez de points.');
  const ele = line.ele && line.ele.length === decoded.length ? line.ele : null;
  const thin = thinLine(decoded, ele, MAX_LINE_POINTS);
  return { points: thin.points, ele: thin.ele, lengthM: 0, ascentM: line.ascentM ?? null };
}

const LegRequestSchema = z.object({
  waypoints: z.array(LatLonSchema).min(2).max(3),
  profile: z.string().max(40).optional(),
});

export type LegResponse = { ok: true; points: LatLon[]; ele: number[] | null } | { ok: false; error: string };

/** The road through the two or three points around an edited point of a loaded line. */
export async function legFromRequest(input: unknown, fetcher: typeof fetch = fetch): Promise<LegResponse> {
  const parsed = LegRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Demande invalide.' };
  try {
    const { points, ele } = await brouterRoute(parsed.data.waypoints as LatLon[], parsed.data.profile, fetcher);
    return { ok: true, points, ele };
  } catch (e) {
    return { ok: false, error: `Itinéraire impossible : ${e instanceof Error ? e.message : 'le calculateur ne répond pas'}.` };
  }
}

/** Answers a planner request: a plan, or the French reason there is none. */
export async function planFromRequest(input: unknown, deps: PlanDeps = {}): Promise<PlanResponse> {
  const parsed = PlanRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Demande invalide.' };
  const req = parsed.data;
  const now = deps.now ?? new Date();
  const depart = brusselsInstant(req.date, req.time);
  if (!depart) return { ok: false, error: 'Date ou heure de départ invalide.' };
  if (depart.getTime() > now.getTime() + FORECAST_DAYS * 86_400_000) {
    return { ok: false, error: `La prévision ne va que ${FORECAST_DAYS} jours en avant : choisissez un départ plus proche.` };
  }
  if (depart.getTime() < now.getTime() - PAST_DAYS * 86_400_000) {
    return { ok: false, error: `Le vent n’est relu que ${PAST_DAYS} jours en arrière : choisissez un départ plus récent.` };
  }
  const fetcher = deps.fetcher ?? fetch;
  try {
    const route = await lineOf(req.line, fetcher);
    const plan = await buildPlan(route, { depart, speedKmh: req.speedKmh ?? CLUB_PACE_KMH }, fetcher, now);
    return { ok: true, plan };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Le parcours n’a pas pu être calculé.' };
  }
}
