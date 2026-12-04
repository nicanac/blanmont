import { describe, it, expect } from 'vitest';
import { competitionRanks, ordinalRank, podiumColumns, rankMovements, tiedRankSet } from '@/app/leaderboard/ranking';

describe('leaderboard ranking helpers (#305)', () => {
  it('gives tied riders the same competition rank and skips the next one', () => {
    const ranks = competitionRanks([
      { id: 'a', score: 39 },
      { id: 'b', score: 39 },
      { id: 'c', score: 30 },
      { id: 'd', score: 30 },
      { id: 'e', score: 12 },
    ]);
    expect(ranks).toEqual({ a: 1, b: 1, c: 3, d: 3, e: 5 });
    expect([...tiedRankSet(ranks)]).toEqual([1, 3]);
  });

  it('writes French ordinals, with ex æquo for a shared rank', () => {
    expect(ordinalRank(1)).toBe('1er');
    expect(ordinalRank(2)).toBe('2e');
    expect(ordinalRank(3)).toBe('3e');
    expect(ordinalRank(1, true)).toBe('1er ex æquo');
    expect(ordinalRank(2, true)).toBe('2e ex æquo');
  });

  it('puts the winner in the middle, unless first place is shared', () => {
    expect(podiumColumns([1, 2, 3])).toEqual([1, 0, 2]);
    expect(podiumColumns([1, 2, 2])).toEqual([1, 0, 2]);
    expect(podiumColumns([1, 1, 3])).toEqual([0, 1, 2]);
    expect(podiumColumns([1, 1, 1])).toEqual([0, 1, 2]);
    expect(podiumColumns([1])).toEqual([1]);
  });
});

describe('rank movement at the latest ride', () => {
  // Saturdays 4, 11 and 18 April 2026; the 18th is the latest ride.
  const entries = [
    { id: 'a', rides: 2, dates: ['2026-04-04', '2026-04-11'] },
    { id: 'b', rides: 2, dates: ['2026-04-11', '2026-04-18'] },
    { id: 'c', rides: 3, dates: ['2026-04-04', '2026-04-11', '2026-04-18'] },
    { id: 'd', rides: 1, dates: ['2026-04-18'] },
    { id: 'z', rides: 0, dates: [] },
  ];

  it('compares the rank before the latest ride with the rank now', () => {
    const { lastRide, moves } = rankMovements(entries, 2026);
    expect(lastRide).toBe('2026-04-18');
    // Before: a 2, c 2 (1st ex æquo), b 1 (3rd). Now: c 3 (1st), a 2 and b 2 (2nd ex æquo), d 1 (4th).
    expect(moves).toEqual({ a: -1, b: 1, c: 0, d: null });
  });

  it('counts no move for a Sunday ride after the Saturday of the same weekend', () => {
    const weekend = [
      { id: 'a', rides: 2, dates: ['2026-04-04', '2026-04-11', '2026-04-12'] },
      { id: 'b', rides: 2, dates: ['2026-04-04', '2026-04-11'] },
    ];
    expect(rankMovements(weekend, 2026)).toEqual({ lastRide: '2026-04-12', moves: { a: 0, b: 0 } });
  });

  it('has nothing to compare before the second ride of the season', () => {
    expect(rankMovements([{ id: 'a', rides: 1, dates: ['2026-04-04'] }], 2026)).toEqual({ lastRide: null, moves: {} });
  });
});
