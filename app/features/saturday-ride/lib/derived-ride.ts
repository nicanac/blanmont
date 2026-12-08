/**
 * Pure helpers to derive a Saturday route vote directly from the next Saturday
 * calendar ride (`CalendarEvent`): its linked trace(s) plus its `alternative`.
 * Safe for both server and client use.
 */
import { rideTraces } from '@/app/lib/ride-traces';
import type { CalendarEvent, SaturdayRide, Trace } from '@/app/types';

export type CandidateOrigin = 'principal' | 'extra' | 'alternative' | 'catalog';

export interface SaturdayRideCandidateMeta {
  traceId: string;
  origin: CandidateOrigin;
  badgeLabel?: string;
  /** True when the candidate was synthesized from an event link or alternative text rather than a catalog trace. */
  isSynthetic?: boolean;
  /** Member-only GPX route (`/api/trace/<eventId>?t=<index>`), omitted for unauthenticated visitors. */
  memberOnlyGpxUrl?: string;
}

export interface DerivedSaturdayRide {
  ride: SaturdayRide;
  candidateTraces: Trace[];
  candidateMeta: Record<string, SaturdayRideCandidateMeta>;
  eventId: string;
  eventDeparture?: string;
  eventLocation?: string;
}

const BRUSSELS_TZ = 'Europe/Brussels';

function sanitizeIdPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function parseDistanceFromText(raw?: string | null): number {
  const trimmed = raw?.trim();
  if (!trimmed) return 0;
  const kmMatch = /(\d+(?:[.,]\d+)?)\s*km\b/i.exec(trimmed);
  if (kmMatch) {
    const val = Number(kmMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  const bareMatch = /^\s*(\d+(?:[.,]\d+)?)\s*$/.exec(trimmed);
  if (bareMatch) {
    const val = Number(bareMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  return 0;
}

function inferSurface(text: string | undefined, eventGroup: string | undefined): string {
  if (text) {
    if (/\bvtt\b/i.test(text)) return 'MTB';
    if (/\bgravel\b/i.test(text)) return 'Gravel';
  }
  if (eventGroup === 'VTT') return 'MTB';
  if (eventGroup === 'Gravel') return 'Gravel';
  return 'Road';
}

/** Today's YYYY-MM-DD in Europe/Brussels (never naive UTC). */
export function brusselsTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BRUSSELS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** True when `isoDate` (YYYY-MM-DD) falls on a Saturday. */
export function isSaturdayIso(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay() === 6;
}

/**
 * Derives a Saturday vote from a single calendar event's linked trace(s) and alternative.
 * Returns `null` when the event has no trace or fewer than 2 distinct voting options.
 */
export function deriveRideFromCalendarEvent(
  event: CalendarEvent,
  catalogTraces: readonly Trace[]
): DerivedSaturdayRide | null {
  const eventTraces = rideTraces(event);
  if (eventTraces.length === 0) return null;

  const catalogById = new Map(catalogTraces.map((t) => [t.id, t]));
  const candidates: Trace[] = [];
  const candidateIds = new Set<string>();
  const candidateNames = new Set<string>();
  const candidateMeta: Record<string, SaturdayRideCandidateMeta> = {};

  for (const t of eventTraces) {
    const origin: CandidateOrigin = t.index === 0 ? 'principal' : 'extra';
    const badgeLabel = t.label || (t.index === 0 ? 'Parcours principal' : undefined);
    const catalogTrace = t.traceId ? catalogById.get(t.traceId) : undefined;

    if (catalogTrace) {
      if (!candidateIds.has(catalogTrace.id)) {
        candidates.push(catalogTrace);
        candidateIds.add(catalogTrace.id);
        candidateNames.add(catalogTrace.name.toLowerCase().trim());
        candidateMeta[catalogTrace.id] = {
          traceId: catalogTrace.id,
          origin,
          badgeLabel,
        };
      }
      continue;
    }

    const syntheticId = sanitizeIdPart(`event_trace_${event.id}_${t.index}`);
    if (candidateIds.has(syntheticId)) continue;
    const name = t.label || event.location || 'Parcours principal';
    const syntheticTrace: Trace = {
      id: syntheticId,
      name,
      distance:
        parseDistanceFromText(t.label) ||
        (t.index === 0 ? parseDistanceFromText(event.distances) : 0),
      surface: inferSurface(t.label, event.group),
      quality: 0,
      description: event.remarks?.trim() || '',
    };
    candidates.push(syntheticTrace);
    candidateIds.add(syntheticId);
    candidateNames.add(name.toLowerCase().trim());
    if (t.label) candidateNames.add(t.label.toLowerCase().trim());
    candidateMeta[syntheticId] = {
      traceId: syntheticId,
      origin,
      badgeLabel,
      isSynthetic: true,
      memberOnlyGpxUrl: `/api/trace/${event.id}?t=${t.index}`,
    };
  }

  const altText = event.alternative?.trim();
  if (altText) {
    const normAlt = altText.toLowerCase().trim();
    const matchedCatalog = catalogTraces.find(
      (t) => t.name.toLowerCase().trim() === normAlt && !candidateIds.has(t.id)
    );

    if (matchedCatalog) {
      candidates.push(matchedCatalog);
      candidateIds.add(matchedCatalog.id);
      candidateNames.add(normAlt);
      candidateMeta[matchedCatalog.id] = {
        traceId: matchedCatalog.id,
        origin: 'alternative',
        badgeLabel: 'Alternative',
      };
    } else if (!candidateNames.has(normAlt)) {
      const altId = sanitizeIdPart(`event_alt_${event.id}`);
      if (!candidateIds.has(altId)) {
        candidates.push({
          id: altId,
          name: altText,
          distance: parseDistanceFromText(altText),
          surface: inferSurface(altText, event.group),
          quality: 0,
          description: 'Alternative proposée pour cette sortie.',
        });
        candidateIds.add(altId);
        candidateMeta[altId] = {
          traceId: altId,
          origin: 'alternative',
          badgeLabel: 'Alternative',
          isSynthetic: true,
        };
      }
    }
  }

  if (candidates.length < 2) return null;

  const ride: SaturdayRide = {
    id: sanitizeIdPart(`event_ride_${event.id}`),
    date: event.isoDate,
    candidateTraceIds: candidates.map((c) => c.id),
    status: 'Voting',
  };

  return {
    ride,
    candidateTraces: candidates,
    candidateMeta,
    eventId: event.id,
    eventDeparture: event.departure,
    eventLocation: event.location,
  };
}

/**
 * Picks the next Saturday calendar event that produces a votable pair/set of options.
 * When `preferredDate` is given (e.g. from the active weekend poll), that date is checked first.
 */
export function pickNextSaturdayEventForVote(
  events: readonly CalendarEvent[],
  catalogTraces: readonly Trace[],
  options: { preferredDate?: string; todayIso?: string } = {}
): DerivedSaturdayRide | null {
  const todayIso = options.todayIso ?? brusselsTodayIso();

  if (options.preferredDate && isSaturdayIso(options.preferredDate)) {
    const preferred = events.filter((e) => e.isoDate === options.preferredDate);
    for (const ev of preferred) {
      const derived = deriveRideFromCalendarEvent(ev, catalogTraces);
      if (derived) return derived;
    }
  }

  const upcomingSaturdays = events
    .filter((e) => e.isoDate >= todayIso && isSaturdayIso(e.isoDate))
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  for (const ev of upcomingSaturdays) {
    const derived = deriveRideFromCalendarEvent(ev, catalogTraces);
    if (derived) return derived;
  }

  return null;
}

/**
 * Merges explicit active RTDB rides (`status === 'Voting'`) with an optional derived ride
 * (deduplicating by date so an explicit ride takes precedence for the same Saturday) and
 * returns only the Trace objects referenced by those active rides.
 */
export function mergeActiveSaturdayRides(
  explicitRides: readonly SaturdayRide[],
  derived: DerivedSaturdayRide | null,
  catalogTraces: readonly Trace[]
): {
  activeRides: SaturdayRide[];
  traces: Trace[];
  candidateMeta: Record<string, SaturdayRideCandidateMeta>;
} {
  const activeExplicit = explicitRides.filter((r) => r.status === 'Voting');
  const activeRides: SaturdayRide[] = [...activeExplicit];
  let candidateMeta: Record<string, SaturdayRideCandidateMeta> = {};

  if (derived && !activeExplicit.some((r) => r.date === derived.ride.date)) {
    activeRides.push(derived.ride);
    candidateMeta = { ...derived.candidateMeta };
  }

  activeRides.sort((a, b) => a.date.localeCompare(b.date));

  const traceById = new Map<string, Trace>(catalogTraces.map((t) => [t.id, t]));
  if (derived) {
    for (const t of derived.candidateTraces) {
      if (!traceById.has(t.id)) {
        traceById.set(t.id, t);
      }
    }
  }

  const seenTraceIds = new Set<string>();
  const traces: Trace[] = [];
  for (const ride of activeRides) {
    for (const id of ride.candidateTraceIds) {
      if (seenTraceIds.has(id)) continue;
      const trace = traceById.get(id);
      if (trace) {
        seenTraceIds.add(id);
        traces.push(trace);
      }
    }
  }

  return { activeRides, traces, candidateMeta };
}
