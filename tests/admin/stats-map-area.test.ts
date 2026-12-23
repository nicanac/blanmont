/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { linesNearClub } from '@/app/admin/statistics/components/StatsTracesMap';

type Line = [number, number][];
const club: Line = [[50.62, 4.64], [50.46, 4.86]];
const spain: Line = [[37.2, -3.6], [37.1, -3.4]];

describe('area the club route map opens on', () => {
  it('leaves out routes that start far from Blanmont', () => {
    expect(linesNearClub([club, spain])).toEqual([club]);
  });
  it('shows every route when none starts near the club', () => {
    expect(linesNearClub([spain])).toEqual([spain]);
  });
});
