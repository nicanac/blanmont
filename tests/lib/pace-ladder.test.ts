import { describe, it, expect } from 'vitest';
import { PACE_GROUPS } from '@/app/constants/cycling';
import { paceAxis, paceLadder, paceOverlaps, paceText, parsePace } from '@/app/lib/pace-ladder';

describe('pace ladder', () => {
  it('reads closed, open-upward and open-downward paces, and skips terrain labels', () => {
    expect(parsePace('25–28 km/h')).toEqual({ min: 25, max: 28 });
    expect(parsePace('> 30 km/h')).toEqual({ min: 30, max: null });
    expect(parsePace('< 25 km/h')).toEqual({ min: null, max: 25 });
    expect(parsePace('24,5-27 km/h')).toEqual({ min: 24.5, max: 27 });
    expect(parsePace('Sentiers')).toBeNull();
    expect(parsePace('Chemins & routes')).toBeNull();
  });

  it('puts every road group on one even axis with room past the open ends', () => {
    const { axis, rungs } = paceLadder(PACE_GROUPS);
    expect(axis).toEqual({ min: 20, max: 34 });
    expect(rungs.map((r) => r.id)).toEqual(['A', 'B', 'BC', 'C']);
    const a = rungs.find((r) => r.id === 'A');
    expect(a).toMatchObject({ min: 30, max: null, from: 30, to: 34 });
    expect(paceAxis([])).toEqual({ min: 20, max: 34 });
  });

  it('names where groups share a pace', () => {
    const { rungs } = paceLadder(PACE_GROUPS);
    expect(paceOverlaps(rungs)).toEqual([
      { a: 'B', b: 'BC', from: 25, to: 27 },
      { a: 'BC', b: 'C', from: 24, to: 25 },
    ]);
  });

  it('says a range in words', () => {
    expect(paceText({ min: 25, max: 28 })).toBe('de 25 à 28 km/h');
    expect(paceText({ min: 30, max: null })).toBe('plus de 30 km/h');
    expect(paceText({ min: null, max: 25 })).toBe('moins de 25 km/h');
  });
});
