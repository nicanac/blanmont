import { getActiveRides, getTraceSummaries, getVotes } from './firebase';
import { getCalendarEvents } from './firebase/calendar';
import { getSaturdayRideSettings } from './firebase/saturday-ride-settings';
import {
  mergeActiveSaturdayRides,
  pickNextSaturdayEventForVote,
  type SaturdayRideCandidateMeta,
} from '@/app/features/saturday-ride/lib/derived-ride';
import type { CalendarEvent, SaturdayRide, Trace, Vote } from '@/app/types';

export interface SaturdayRideEmbedData {
  enabled: boolean;
  activeRides: SaturdayRide[];
  traces: Trace[];
  votes: Vote[];
  candidateMeta: Record<string, SaturdayRideCandidateMeta>;
}

/**
 * Loads Saturday route vote state for `/saturday-ride` and `/sondage`.
 * - Honors the back-office toggle (`saturday-ride-settings`).
 * - Auto-derives candidates from the next Saturday calendar ride's linked trace(s) + alternative.
 * - Strips member IDs and member-only GPX links for unauthenticated visitors (zero PII leak).
 */
export async function loadSaturdayRideVoteData(options?: {
  preferredDate?: string;
  events?: CalendarEvent[];
  sessionUser?: { id: string } | null;
}): Promise<SaturdayRideEmbedData> {
  const settings = await getSaturdayRideSettings();
  if (!settings.enabled) {
    return {
      enabled: false,
      activeRides: [],
      traces: [],
      votes: [],
      candidateMeta: {},
    };
  }

  const [explicitRides, catalogTraces, calendarEvents] = await Promise.all([
    getActiveRides(),
    getTraceSummaries(),
    options?.events ? Promise.resolve(options.events) : getCalendarEvents(),
  ]);

  const derived = pickNextSaturdayEventForVote(calendarEvents, catalogTraces, {
    preferredDate: options?.preferredDate,
  });

  const { activeRides, traces, candidateMeta: rawMeta } = mergeActiveSaturdayRides(
    explicitRides,
    derived,
    catalogTraces
  );

  const rawVotes: Vote[] = [];
  await Promise.all(
    activeRides.map(async (ride) => {
      const rideVotes = await getVotes(ride.id);
      rawVotes.push(...rideVotes);
    })
  );

  const isSignedIn = Boolean(options?.sessionUser);
  const votes = isSignedIn
    ? rawVotes
    : rawVotes.map((v) => ({
        id: v.id,
        rideId: v.rideId,
        memberId: '',
        traceId: v.traceId,
      }));

  const candidateMeta = isSignedIn
    ? rawMeta
    : Object.fromEntries(
        Object.entries(rawMeta).map(([id, meta]) => {
          const { memberOnlyGpxUrl: _omitted, ...publicMeta } = meta;
          return [id, publicMeta];
        })
      );

  return {
    enabled: true,
    activeRides,
    traces,
    votes,
    candidateMeta,
  };
}
