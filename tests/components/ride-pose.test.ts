import { describe, it, expect } from 'vitest';
import { RIDE_END_MS, SHIN, THIGH, UPPER_ARM, FOREARM, GROUND_Y, dist, pedalProgress, ridePose, solveJoint } from '@/app/components/outfit/ride-pose';

describe('ride-off kinematics', () => {
  it('starts and ends on the same stopped pose, the crank back where it started', () => {
    const a = ridePose(0);
    const b = ridePose(RIDE_END_MS);
    const turn = 2 * Math.PI;
    expect(((b.crank - a.crank) % turn + turn) % turn).toBeCloseTo(0, 6);
    for (const key of ['hip', 'shoulder', 'head'] as const) {
      expect(b[key].x).toBeCloseTo(a[key].x, 6);
      expect(b[key].y).toBeCloseTo(a[key].y, 6);
    }
    expect(b.near.end.y).toBeCloseTo(a.near.end.y, 6);
    expect(b.speed).toBe(0);
  });

  it('wipes in, then the bike rolls forward only', () => {
    expect(ridePose(0).reveal).toBe(0);
    expect(ridePose(450).reveal).toBe(1);
    let last = -1;
    for (let t = 0; t <= RIDE_END_MS; t += 25) {
      const { travel } = ridePose(t);
      expect(travel).toBeGreaterThanOrEqual(last);
      last = travel;
    }
    expect(last).toBeGreaterThan(1000);
  });

  it('keeps bone lengths whenever the foot and hand are in reach, and the feet above the road', () => {
    for (let t = 0; t <= RIDE_END_MS; t += 20) {
      const p = ridePose(t);
      for (const leg of [p.near, p.far]) {
        expect(dist(leg.root, leg.joint)).toBeCloseTo(THIGH, 4);
        if (dist(leg.root, leg.end) < THIGH + SHIN - 0.01) expect(dist(leg.joint, leg.end)).toBeCloseTo(SHIN, 4);
        expect(leg.joint.x).toBeGreaterThan(leg.root.x); // knee forward
        expect(leg.end.y).toBeLessThanOrEqual(GROUND_Y);
      }
      expect(dist(p.nearArm.root, p.nearArm.joint)).toBeCloseTo(UPPER_ARM, 4);
      if (dist(p.nearArm.root, p.nearArm.end) < UPPER_ARM + FOREARM - 0.01) expect(dist(p.nearArm.joint, p.nearArm.end)).toBeCloseTo(FOREARM, 4);
    }
  });

  it('spins the cadence up and down continuously, covering the whole crank travel', () => {
    expect(pedalProgress(0)).toEqual({ s: 0, v: 0 });
    expect(pedalProgress(1).s).toBeCloseTo(1, 9);
    for (let u = 0.01; u < 1; u += 0.01) {
      expect(pedalProgress(u).s).toBeGreaterThan(pedalProgress(u - 0.01).s);
      expect(Math.abs(pedalProgress(u).v - pedalProgress(u - 0.001).v)).toBeLessThan(0.02);
    }
  });

  it('solves a straight limb when the target is out of reach', () => {
    const j = solveJoint({ x: 0, y: 0 }, { x: 0, y: 100 }, 10, 10, -1);
    expect(j.x).toBeCloseTo(0, 2);
    expect(j.y).toBeCloseTo(10, 3);
  });
});
