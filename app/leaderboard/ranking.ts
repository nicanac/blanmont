/**
 * Competition ranking helpers of the leaderboard (1, 1, 3, 4…): who is tied, how a rank is
 * written in French, and where a podium card sits on a wide screen (#305).
 */

import { calculateMemberCarres, parseDateInfo } from '../lib/carreVert';
import { seasonRideDates } from '../components/carte/AttendanceStrip';

/** Competition ranks (1, 1, 3, 4…) of rows already sorted by descending score. */
export function competitionRanks(rows: ReadonlyArray<{ id: string; score: number }>): Record<string, number> {
  const ranks: Record<string, number> = {};
  rows.forEach((row, index) => {
    ranks[row.id] = index > 0 && row.score === rows[index - 1].score ? ranks[rows[index - 1].id] : index + 1;
  });
  return ranks;
}

/** The ranks held by more than one row. */
export function tiedRankSet(ranks: Readonly<Record<string, number>>): Set<number> {
  const seen = new Set<number>();
  const tied = new Set<number>();
  for (const rank of Object.values(ranks)) {
    if (seen.has(rank)) tied.add(rank);
    seen.add(rank);
  }
  return tied;
}

/** "1er", "2e", "3e"; "1er ex æquo" when the rank is shared. */
export function ordinalRank(rank: number, tied = false): string {
  const base = rank === 1 ? '1er' : `${rank}e`;
  return tied ? `${base} ex æquo` : base;
}

/**
 * Column (0-based) of each podium card on a wide screen, in the order of the cards.
 * The winner sits in the middle, except when first place is shared: nobody stands above
 * the other, so the cards keep the reading order (and the phone order) from left to right.
 */
export function podiumColumns(ranks: readonly number[]): number[] {
  const sharedFirst = ranks.length > 1 && ranks[0] === ranks[1];
  return sharedFirst ? ranks.map((_, i) => i) : ranks.map((_, i) => [1, 0, 2][i]);
}

export interface RankMovements {
  /** ISO date of the season's latest ride, the one the movement is measured across; null without two rides. */
  lastRide: string | null;
  /** Places gained (positive) or lost (negative) at that ride; null when the rider was not ranked before it. */
  moves: Record<string, number | null>;
}

/**
 * Rank movement of each ranked rider at the season's latest ride: the competition rank
 * before that ride (rides minus the carré it added) against the rank now.
 */
export function rankMovements(
  entries: ReadonlyArray<{ id: string; rides: number; dates: string[] }>,
  year: number
): RankMovements {
  const rideDates = seasonRideDates(
    entries.map((e) => e.dates),
    year
  );
  if (rideDates.length < 2) return { lastRide: null, moves: {} };
  const lastRide = rideDates[rideDates.length - 1];

  const ranked = entries.filter((e) => e.rides > 0);
  const before = ranked.map((e) => {
    const withoutLast = e.dates.filter((d) => parseDateInfo(d)?.isoDate !== lastRide);
    if (withoutLast.length === e.dates.length) return { id: e.id, score: e.rides };
    // A Sunday ride after the Saturday of the same weekend adds no carré.
    const added = calculateMemberCarres(e.dates, year).carres - calculateMemberCarres(withoutLast, year).carres;
    return { id: e.id, score: e.rides - added };
  });

  const byScore = (rows: { id: string; score: number }[]): { id: string; score: number }[] => [...rows].sort((a, b) => b.score - a.score);
  const now = competitionRanks(byScore(ranked.map((e) => ({ id: e.id, score: e.rides }))));
  const prev = competitionRanks(byScore(before.filter((r) => r.score > 0)));

  const moves: Record<string, number | null> = {};
  for (const e of ranked) moves[e.id] = prev[e.id] === undefined ? null : prev[e.id] - now[e.id];
  return { lastRide, moves };
}
