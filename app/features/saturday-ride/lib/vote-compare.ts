/**
 * Pure helpers behind the Saturday vote: each candidate's share of the ride's votes and
 * the facts that compare the candidates side by side (km, D+, climb per km, direction).
 * Components only draw what these return, so the rules are unit-tested here.
 */
import { CATEGORY_INKS, type ChartInk } from '@/app/lib/inks';
import { segmentShares } from '@/app/components/carte/SegmentBar';
import { measured } from '@/app/utils/format';
import type { Trace } from '@/app/types';

export interface CandidateShare {
  traceId: string;
  votes: number;
  /** Whole percent of the ride's votes; the shares of a ride add up to 100. */
  percent: number;
  /** Spot ink of the candidate in the ride's share bar (stable by candidate order). */
  ink: ChartInk;
}

/** Shares of the ride's votes, in candidate order; percent 0 everywhere when nobody voted. */
export function candidateShares(
  candidateIds: ReadonlyArray<string>,
  voteCounts: Readonly<Record<string, number>>
): { total: number; shares: CandidateShare[] } {
  const votes = candidateIds.map((id) => Math.max(0, voteCounts[id] ?? 0));
  const percents = segmentShares(votes);
  return {
    total: votes.reduce((acc, v) => acc + v, 0),
    shares: candidateIds.map((traceId, i) => ({
      traceId,
      votes: votes[i],
      percent: percents[i],
      ink: CATEGORY_INKS[i % CATEGORY_INKS.length],
    })),
  };
}

/** "3 votes sur 8 (38 %)", or "Aucun vote pour l’instant" before the first vote. */
export function shareReading(votes: number, total: number, percent: number): string {
  if (total === 0) return 'Aucun vote pour l’instant';
  return `${votes} vote${votes > 1 ? 's' : ''} sur ${total} (${percent} %)`;
}

export interface CandidateFacts {
  traceId: string;
  name: string;
  polyline?: string;
  distanceKm: number | null;
  elevationM: number | null;
  /** Metres climbed per km, one decimal; null when distance or climb is unknown. */
  climbPerKm: number | null;
  direction: string | null;
}

/** The facts compared across the candidates of a ride, in candidate order. */
export function candidateFacts(traces: ReadonlyArray<Trace>): CandidateFacts[] {
  return traces.map((t) => {
    const distanceKm = measured(t.distance);
    const elevationM = measured(t.elevation);
    return {
      traceId: t.id,
      name: t.name,
      polyline: t.polyline,
      distanceKm,
      elevationM,
      climbPerKm: distanceKm && elevationM ? Math.round((elevationM / distanceKm) * 10) / 10 : null,
      direction: t.direction?.trim() || null,
    };
  });
}

/**
 * The candidate at the extreme of a measure ("le plus court", "le plus vallonné"), only when
 * the measure is known for at least two candidates and one value stands alone.
 */
export function extremeOf(
  facts: ReadonlyArray<CandidateFacts>,
  pick: (f: CandidateFacts) => number | null,
  side: 'min' | 'max'
): string | null {
  const known = facts.filter((f) => pick(f) !== null);
  if (known.length < 2) return null;
  const values = known.map((f) => pick(f) as number);
  const target = side === 'min' ? Math.min(...values) : Math.max(...values);
  const hits = known.filter((f) => pick(f) === target);
  return hits.length === 1 ? hits[0].traceId : null;
}
