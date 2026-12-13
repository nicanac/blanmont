import { describe, expect, it } from 'vitest';
import {
  ascentM,
  cumulativeM,
  elevationFromProfile,
  lengthM,
  profileSamples,
  smoothElevation,
  thinLine,
  type LatLon,
} from '@/app/features/planner/lib/geo';
import {
  brusselsInstant,
  brusselsParts,
  clubDeparture,
  clubHour,
  departurePresets,
  nextClubDay,
} from '@/app/features/planner/lib/time';
import { outAndBack, START } from './fixtures';

describe('planner geometry', () => {
  it('measures the line along its points', () => {
    const line = outAndBack(90);
    const d = cumulativeM(line);
    expect(d[0]).toBe(0);
    expect(d[90]).toBeGreaterThan(9_900);
    expect(d[90]).toBeLessThan(10_100);
    expect(lengthM(line)).toBeCloseTo(d[d.length - 1], 6);
  });

  it('thins a dense line under the cap, keeping both ends and the elevations aligned', () => {
    // a wiggly line: a straight one would thin to two points at once
    const dense: LatLon[] = Array.from({ length: 5000 }, (_, i) => [START[0] + i * 0.0001, START[1] + 0.0003 * Math.sin(i / 7)]);
    const ele = dense.map((_, i) => 100 + i / 100);
    const thin = thinLine(dense, ele, 600);
    expect(thin.points.length).toBeLessThanOrEqual(600);
    expect(thin.points[0]).toEqual(dense[0]);
    expect(thin.points[thin.points.length - 1]).toEqual(dense[dense.length - 1]);
    expect(thin.ele).toHaveLength(thin.points.length);
    expect(thin.ele?.[thin.ele.length - 1]).toBe(ele[ele.length - 1]);
  });

  it('keeps a short line as it is', () => {
    const line = outAndBack(3);
    expect(thinLine(line, null, 100)).toEqual({ points: line, ele: null });
  });

  it('sums the climb of a smoothed ramp and ignores GPS noise', () => {
    const d = Array.from({ length: 101 }, (_, i) => i * 50);
    const ramp = d.map((_, i) => 100 + i + (i % 2 ? 0.8 : -0.8));
    const climb = ascentM(smoothElevation(d, ramp));
    expect(climb).toBeGreaterThan(90);
    expect(climb).toBeLessThan(102);
  });

  it('samples the profile for the chart, ending on the last point', () => {
    const line = outAndBack(90);
    const ele = line.map((_, i) => 100 + (i < 91 ? i : 181 - i));
    const { samples, index } = profileSamples(line, ele, 50);
    expect(samples.length).toBe(index.length);
    expect(samples.length).toBeLessThanOrEqual(52);
    expect(index[index.length - 1]).toBe(line.length - 1);
    expect(samples[0]).toEqual([0, 100]);
  });

  it('spreads a stored [km, m] profile over the line by distance', () => {
    const line = outAndBack(90);
    const ele = elevationFromProfile(line, [
      [0, 100],
      [10, 200],
      [20, 100],
    ]);
    expect(ele).toHaveLength(line.length);
    expect(ele?.[0]).toBeCloseTo(100, 0);
    expect(ele?.[90]).toBeGreaterThan(190);
    expect(ele?.[line.length - 1]).toBeCloseTo(100, 0);
    expect(elevationFromProfile(line, undefined)).toBeNull();
  });
});

describe('club time (Europe/Brussels)', () => {
  it('reads a Blanmont wall-clock departure in winter and summer time', () => {
    expect(brusselsInstant('2026-12-19', '13:00')?.toISOString()).toBe('2026-12-19T12:00:00.000Z');
    expect(brusselsInstant('2026-07-04', '08:30')?.toISOString()).toBe('2026-07-04T06:30:00.000Z');
    expect(brusselsInstant('2026-12-19', '25:00')).toBeNull();
    expect(brusselsInstant('19/12/2026', '13:00')).toBeNull();
  });

  it('lands on the right side of the clock change', () => {
    // 29 March 2026: clocks go from 2:00 to 3:00; 9:00 is already summer time
    expect(brusselsInstant('2026-03-29', '09:00')?.toISOString()).toBe('2026-03-29T07:00:00.000Z');
  });

  it('prints instants the French way in Brussels time', () => {
    expect(brusselsParts(new Date('2026-12-19T12:30:00Z'))).toEqual({ date: '2026-12-19', hour: 13, minute: 30 });
    expect(clubHour('2026-12-19T12:30:00Z')).toBe('13 h 30');
    expect(clubHour('2026-07-04T07:00:00Z')).toBe('9 h');
    expect(clubDeparture('2026-12-19T12:00:00Z')).toBe('samedi 19 décembre, 13 h');
  });

  it('offers the next Saturday and Sunday departures of the club', () => {
    // Wednesday 16 December 2026: winter time, Saturday 13 h
    expect(departurePresets(new Date('2026-12-16T10:00:00Z'))).toEqual([
      { id: 'samedi', label: 'Samedi 13 h', date: '2026-12-19', time: '13:00' },
      { id: 'dimanche', label: 'Dimanche 9 h', date: '2026-12-20', time: '09:00' },
    ]);
    // Wednesday 1 July 2026: summer time, Saturday 8 h 30
    expect(departurePresets(new Date('2026-07-01T10:00:00Z'))[0]).toMatchObject({ date: '2026-07-04', time: '08:30', label: 'Samedi 8 h 30' });
  });

  it('moves to next week once the day is over', () => {
    expect(nextClubDay(6, new Date('2026-12-19T08:00:00Z'))).toBe('2026-12-19');
    expect(nextClubDay(6, new Date('2026-12-19T15:00:00Z'))).toBe('2026-12-26');
  });
});
