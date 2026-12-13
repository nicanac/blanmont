import { describe, expect, it } from 'vitest';
import {
  BODY,
  MAX_CAST,
  buildLap,
  castSize,
  clockLap,
  formation,
  hash01,
  pedalLeg,
  placeLap,
  sampleLap,
  type LapSample,
} from '@/app/annee/[year]/peloton';
import { CLOCK_RADIUS, clockPoint } from '@/app/lib/year-review-story';

const sample = (): LapSample => ({ x: 0, y: 0, dx: 0, dy: 0 });

describe('peloton laps', () => {
  it('measures a closed lap and wraps both ways', () => {
    const lap = buildLap([10, 10, 20, 10, 20, 20, 10, 20]);
    expect(lap.length).toBeCloseTo(40, 5);
    const a = sampleLap(lap, 5, sample());
    expect([a.x, a.y, a.dx, a.dy]).toEqual([15, 10, 1, 0]);
    const b = sampleLap(lap, 45, sample());
    expect(b.x).toBeCloseTo(15);
    const c = sampleLap(lap, -5, sample());
    // 5 % before the start: on the closing leg, heading north.
    expect([c.x, c.y]).toEqual([10, 15]);
    expect(c.dy).toBe(-1);
  });

  it('clamps courses to the sheet and drops repeated points', () => {
    const lap = buildLap([-5, 50, -5, 50, 50, 50, 50, 120]);
    expect(Array.from(lap.points)).toEqual([0, 50, 50, 50, 50, 100]);
  });

  it('loops a course-less ride round its column, along the clock', () => {
    const angle = 1.2;
    const lap = clockLap(angle);
    const mark = clockPoint(angle);
    const radial = { x: (mark.x - 50) / CLOCK_RADIUS, y: (mark.y - 50) / CLOCK_RADIUS };
    const outer = 2 * 0.22 * (CLOCK_RADIUS + 2.2);
    const inner = 2 * 0.22 * (CLOCK_RADIUS - 2.2);
    // Halfway along the outer arc: alongside its column, outside the ring, riding the way the year turns.
    const out = sampleLap(lap, outer / 2, sample());
    expect(Math.hypot(out.x - mark.x, out.y - mark.y)).toBeLessThan(2.6);
    expect(Math.hypot(out.x - 50, out.y - 50)).toBeGreaterThan(CLOCK_RADIUS);
    expect(Math.abs(out.dx * radial.x + out.dy * radial.y)).toBeLessThan(0.05);
    expect(out.dx * -radial.y + out.dy * radial.x).toBeGreaterThan(0.95);
    // Halfway along the inner arc: back inside the ring, the other way.
    const back = sampleLap(lap, outer + Math.PI * 2.2 + inner / 2, sample());
    expect(Math.hypot(back.x - mark.x, back.y - mark.y)).toBeLessThan(2.6);
    expect(Math.hypot(back.x - 50, back.y - 50)).toBeLessThan(CLOCK_RADIUS);
    expect(back.dx * -radial.y + back.dy * radial.x).toBeLessThan(-0.95);
    // Two arcs and two half turns, closed without a jump.
    const expected = outer + inner + 2 * Math.PI * 2.2;
    expect(lap.length).toBeGreaterThan(expected * 0.95);
    expect(lap.length).toBeLessThan(expected * 1.05);
    let longest = 0;
    for (let i = 0; i + 3 < lap.points.length; i += 2) {
      longest = Math.max(longest, Math.hypot(lap.points[i + 2] - lap.points[i], lap.points[i + 3] - lap.points[i + 1]));
    }
    expect(longest).toBeLessThan(1);
  });

  it('circles the Place for the opening shot', () => {
    const lap = placeLap(5);
    expect(lap.length).toBeCloseTo(2 * Math.PI * 5, 0);
  });
});

describe('peloton cast', () => {
  it('draws one figure per rider within bounds', () => {
    expect(castSize(1)).toBe(3);
    expect(castSize(17)).toBe(17);
    expect(castSize(80)).toBe(MAX_CAST);
  });

  it('rides two abreast with the odd last rider in the middle', () => {
    expect([0, 1, 2, 3, 4].map((j) => formation(j, 5))).toEqual([
      { row: 0, lane: -1 },
      { row: 0, lane: 1 },
      { row: 1, lane: -1 },
      { row: 1, lane: 1 },
      { row: 2, lane: 0 },
    ]);
  });

  it('hashes to a stable 0–1 value', () => {
    expect(hash01(3, 4)).toBe(hash01(3, 4));
    expect(hash01(3, 4)).not.toBe(hash01(4, 3));
    for (let k = 0; k < 50; k++) {
      const v = hash01(k, k * 7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('pedal stroke', () => {
  it('keeps the bones their length and the knee in front, all round the crank', () => {
    for (let k = 0; k < 24; k++) {
      const phase = (k / 24) * 2 * Math.PI;
      const leg = pedalLeg(phase);
      expect(Math.hypot(leg.knee.x - leg.hip.x, leg.knee.y - leg.hip.y)).toBeCloseTo(BODY.thigh, 6);
      expect(Math.hypot(leg.foot.x - leg.knee.x, leg.foot.y - leg.knee.y)).toBeCloseTo(BODY.shin, 3);
      expect(Math.hypot(leg.foot.x - BODY.bottomBracket.x, leg.foot.y - BODY.bottomBracket.y)).toBeCloseTo(BODY.crank, 6);
      // The knee bends forward of the hip-to-foot line.
      const cross = (leg.foot.x - leg.hip.x) * (leg.knee.y - leg.hip.y) - (leg.foot.y - leg.hip.y) * (leg.knee.x - leg.hip.x);
      expect(cross).toBeGreaterThan(0);
    }
  });

  it('turns the crank forward: top at 0, front at a quarter turn', () => {
    expect(pedalLeg(0).foot.y).toBeCloseTo(BODY.bottomBracket.y + BODY.crank);
    expect(pedalLeg(Math.PI / 2).foot.x).toBeCloseTo(BODY.bottomBracket.x + BODY.crank);
  });
});
