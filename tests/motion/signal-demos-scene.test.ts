import { describe, expect, it } from 'vitest';
import { cruisePose, ridePose } from '@/app/components/outfit/ride-pose';
import { PLANS, SIGNAL_IDS, frameAt, frameSvg, sceneState } from '@/motion/signal-demos/scene';
import { SIGNALS } from '@/app/securite/data';

describe('cruisePose', () => {
  it('is the riding pose of ridePose without the start and stop', () => {
    const ride = ridePose(2000);
    expect(ride.speed).toBe(1); // mid-ride, full cadence
    const cruise = cruisePose(ride.crank, ride.speed, ride.travel);
    expect(cruise.wheel).toBeCloseTo(ride.wheel, 9);
    for (const key of ['hip', 'shoulder', 'nearPedal', 'farPedal'] as const) {
      expect(cruise[key].x).toBeCloseTo(ride[key].x, 6);
      expect(cruise[key].y).toBeCloseTo(ride[key].y, 6);
    }
    for (const limb of ['near', 'far', 'nearArm', 'farArm'] as const) {
      expect(cruise[limb].joint.x).toBeCloseTo(ride[limb].joint.x, 6);
      expect(cruise[limb].joint.y).toBeCloseTo(ride[limb].joint.y, 6);
    }
  });
});

describe('signal demo scenes', () => {
  it('has one demo per signal of the charter', () => {
    expect([...SIGNAL_IDS].sort()).toEqual(SIGNALS.map((s) => s.id).sort());
  });

  it.each(SIGNAL_IDS)('%s loops without a seam', (id) => {
    const a = sceneState(id, 0);
    const b = sceneState(id, 1);
    const angle = (x: number): number => Math.atan2(Math.sin(x), Math.cos(x));
    expect(angle(b.crank - a.crank)).toBeCloseTo(0, 6);
    // Wheel: 16 spokes, so a rotation of 2π/16 looks the same.
    const spoke = (2 * Math.PI) / 16;
    const wheel = (s: typeof a): number => cruisePose(s.crank).wheel;
    const turns = (wheel(b) - wheel(a) + PLANS[id].turns * 2 * Math.PI * 2.6) / spoke;
    expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-6);
    expect(b.travel).toBeCloseTo(a.travel, 6);
    expect(b.dash).toBeCloseTo(a.dash, 6);
    expect(b.speed).toBeCloseTo(a.speed, 6);
    expect(b.raise).toBeCloseTo(a.raise, 6);
    // What is drawn, not who is who: in « relais » the riders swap places over the loop.
    const drawn = (s: typeof a): string[] =>
      s.riders
        .map(
          (r) =>
            `${r.x.toFixed(3)},${r.y.toFixed(3)},${r.signal > 0.5 ? 'red' : 'ink'},${r.pulse.toFixed(3)}`
        )
        .sort();
    expect(drawn(b)).toEqual(drawn(a));
    expect(b.objects.map((o) => [o.kind, Math.round(o.x), Math.round(o.y)])).toEqual(
      a.objects.map((o) => [o.kind, Math.round(o.x), Math.round(o.y)])
    );
  });

  it.each(SIGNAL_IDS)('%s holds its gesture on the poster frame', (id) => {
    const state = frameAt(id, PLANS[id].poster);
    expect(state.gesture).not.toBeNull();
    expect(state.raise).toBeGreaterThan(0.95);
  });

  it('draws a standalone SVG frame for each theme', () => {
    for (const theme of ['day', 'night'] as const) {
      const svg = frameSvg(frameAt('trou', 38), theme);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160"')).toBe(
        true
      );
      expect(svg).toContain('clip-path="url(#plan-clip)"');
      expect(svg).not.toContain('NaN');
    }
  });
});
