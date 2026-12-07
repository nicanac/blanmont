import { describe, expect, it } from 'vitest';
import { routePath } from '@/app/lib/messages/waypoints';

describe('routePath (the route through a conversation)', () => {
  it('draws nothing for fewer than two waypoints', () => {
    expect(routePath([])).toBe('');
    expect(routePath([{ x: 7, y: 40, turnY: 0 }])).toBe('');
  });

  it('runs straight down the gutter while the same member writes', () => {
    expect(
      routePath([
        { x: 7, y: 40, turnY: 0 },
        { x: 7, y: 100, turnY: 54 },
      ])
    ).toBe('M7 40V100');
  });

  it('crosses in the gap above the answer, with rounded corners', () => {
    expect(
      routePath([
        { x: 7, y: 40, turnY: 0 },
        { x: 300, y: 120, turnY: 60 },
      ])
    ).toBe('M7 40V54Q7 60 13 60H294Q300 60 300 66V120');
  });

  it('crosses right to left too', () => {
    expect(
      routePath([
        { x: 300, y: 40, turnY: 0 },
        { x: 7, y: 120, turnY: 60 },
      ])
    ).toBe('M300 40V54Q300 60 294 60H13Q7 60 7 66V120');
  });

  it('keeps the crossing between the two waypoints when the gap is out of range', () => {
    // turnY above the previous waypoint: the corner starts at the previous waypoint.
    expect(
      routePath([
        { x: 7, y: 40, turnY: 0 },
        { x: 300, y: 120, turnY: 10 },
      ])
    ).toBe('M7 40V40Q7 46 13 46H294Q300 46 300 52V120');
  });

  it('shrinks the corners when two waypoints are very close', () => {
    const d = routePath([
      { x: 7, y: 40, turnY: 0 },
      { x: 300, y: 44, turnY: 42 },
    ]);
    expect(d).toBe('M7 40V40Q7 42 9 42H298Q300 42 300 44V44');
  });
});
