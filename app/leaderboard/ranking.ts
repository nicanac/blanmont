/**
 * Competition ranking helpers of the leaderboard (1, 1, 3, 4…): who is tied, how a rank is
 * written in French, and where a podium card sits on a wide screen (#305).
 */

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
