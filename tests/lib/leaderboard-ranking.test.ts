import { describe, it, expect } from 'vitest';
import { competitionRanks, ordinalRank, podiumColumns, tiedRankSet } from '@/app/leaderboard/ranking';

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
