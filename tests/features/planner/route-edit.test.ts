import { describe, expect, it } from 'vitest';
import { cumulativeM, lengthM, type LatLon } from '@/app/features/planner/lib/geo';
import { placeAlong, placeOnLine } from '@/app/features/planner/lib/key-points';
import {
  addHandle,
  grabLine,
  initialHandles,
  legWaypoints,
  replaceLeg,
  trimEnd,
  waypointInsertIndex,
  type EditableLine,
} from '@/app/features/planner/lib/route-edit';
import { START, outAndBack } from './fixtures';

/** Due north, one point every 111 m. */
const north = (n: number): LatLon[] => Array.from({ length: n + 1 }, (_, i) => [START[0] + i * 0.001, START[1]] as LatLon);
const lineOf = (points: LatLon[], ascentM: number | null = null): EditableLine => ({ points, ele: points.map(() => 100), ascentM });

describe('key points on the line', () => {
  it('read their kilometre and distance on the segment, not on its nearest end', () => {
    const line: LatLon[] = [START, [START[0] + 0.1, START[1]]];
    const at = placeOnLine(line, cumulativeM(line), [START[0] + 0.03, START[1] + 0.001]);
    expect(at?.atM).toBeCloseTo(lengthM(line) * 0.3, -1);
    expect(at?.offM).toBeGreaterThan(60);
    expect(at?.offM).toBeLessThan(80);
  });

  it('take the first pass of an out-and-back, and follow the line when it is reversed', () => {
    const line = outAndBack(90);
    const stop = { id: 'a', lat: START[0] + 0.02, lon: START[1] };
    expect(placeAlong(line, [stop])[0].atM / 1000).toBeCloseTo(2.2, 1);
    const oneWay = north(90);
    expect(placeAlong([...oneWay].reverse(), [stop])[0].atM / 1000).toBeCloseTo(7.8, 1);
  });

  it('come in riding order', () => {
    const at = (id: string, d: number) => ({ id, lat: START[0] + d, lon: START[1] });
    expect(placeAlong(north(90), [at('far', 0.08), at('near', 0.01)]).map((p) => p.id)).toEqual(['near', 'far']);
  });
});

describe('editing a loaded line', () => {
  it('starts with a handle every 5 km or so, ends included', () => {
    const points = north(270); // 30 km
    const handles = initialHandles(points);
    expect(handles[0]).toBe(0);
    expect(handles.at(-1)).toBe(270);
    expect(handles).toHaveLength(7);
    expect(initialHandles(north(1))).toEqual([0, 1]);
  });

  it('adds a handle without touching the line, once', () => {
    const points = north(90);
    const handles = addHandle(points, [0, 45, 90], [START[0] + 0.0201, START[1]]);
    expect(handles).toEqual([0, 20, 45, 90]);
    expect(addHandle(points, handles, points[20])).toEqual(handles);
  });

  it('grabs the line between two handles, never by one of its ends', () => {
    const points = north(90);
    expect(grabLine(points, [0, 45, 90], points[20])).toEqual({ handles: [0, 20, 45, 90], n: 1 });
    expect(grabLine(points, [0, 45, 90], points[0])?.n).toBe(1);
    expect(grabLine(points, [0, 45, 90], points[90])?.n).toBe(2);
    expect(grabLine([START], null, START)).toBeNull();
  });

  it('sets the handles when the line is first grabbed, none right beside the grabbed place', () => {
    const points = north(270); // 30 km, a handle every 45 points or so
    const [, second, ...others] = initialHandles(points);
    expect(Math.abs(second - 47)).toBeLessThan(3);
    expect(grabLine(points, null, points[47])).toEqual({ handles: [0, 47, ...others], n: 1 });
    // A handle on screen stays, however close: the admin put it there.
    expect(grabLine(points, [0, 45, 270], points[47])).toEqual({ handles: [0, 45, 47, 270], n: 2 });
  });

  it('replaces only the road between the two neighbours of a moved handle', () => {
    const line = lineOf(north(90), 500);
    const handles = [0, 30, 60, 90];
    const to: LatLon = [START[0] + 0.045, START[1] + 0.02];
    expect(legWaypoints(line.points, handles, 1, to)).toEqual([line.points[0], to, line.points[60]]);
    const leg = { points: [line.points[0], to, line.points[60]], ele: [100, 150, 100] };
    const next = replaceLeg(line, handles, 1, leg, to);
    expect(next.line.points).toEqual([...leg.points.slice(0, 1), ...leg.points, ...line.points.slice(60)]);
    expect(next.line.points.slice(-31)).toEqual(line.points.slice(60));
    expect(next.line.ele).toHaveLength(next.line.points.length);
    // Every handle still sits on its own place.
    expect(next.handles.map((i) => next.line.points[i])).toEqual([line.points[0], to, line.points[60], line.points[90]]);
    // The catalogue climb is kept and the detour's climb added to it.
    expect(next.line.ascentM).toBeGreaterThan(520);
  });

  it('keeps the handles in place when one is removed, the first one moves or the last one moves', () => {
    const line = lineOf(north(90));
    const handles = [0, 30, 60, 90];
    const removed = replaceLeg(line, handles, 1, { points: [line.points[0], line.points[60]], ele: [100, 100] }, null);
    expect(removed.handles.map((i) => removed.line.points[i])).toEqual([line.points[0], line.points[60], line.points[90]]);

    const start: LatLon = [START[0] - 0.01, START[1]];
    const first = replaceLeg(line, handles, 0, { points: [start, line.points[30]], ele: null }, start);
    expect(first.line.points[0]).toEqual(start);
    expect(first.handles.map((i) => first.line.points[i])).toEqual([start, line.points[30], line.points[60], line.points[90]]);
    // A stretch without elevations leaves no profile rather than a wrong one.
    expect(first.line.ele).toBeNull();

    const end: LatLon = [START[0] + 0.1, START[1]];
    const last = replaceLeg(line, handles, 3, { points: [line.points[60], end], ele: [100, 100] }, end);
    expect(last.line.points.at(-1)).toEqual(end);
    expect(last.handles.at(-1)).toBe(last.line.points.length - 1);
  });

  it('shortens the line when an end is removed', () => {
    const line = lineOf(north(90));
    const cutStart = trimEnd(line, [0, 30, 60, 90], 0);
    expect(cutStart.line.points).toEqual(line.points.slice(30));
    expect(cutStart.handles).toEqual([0, 30, 60]);
    const cutEnd = trimEnd(line, [0, 30, 60, 90], 3);
    expect(cutEnd.line.points).toEqual(line.points.slice(0, 61));
    expect(cutEnd.handles).toEqual([0, 30, 60]);
  });
});

describe('inserting a point in a drawn route', () => {
  it('puts it between the waypoints the road joins there', () => {
    const points = north(90);
    const waypoints = [points[0], points[30], points[60], points[90]];
    expect(waypointInsertIndex(points, waypoints, points[10])).toBe(1);
    expect(waypointInsertIndex(points, waypoints, points[45])).toBe(2);
    expect(waypointInsertIndex(points, waypoints, points[80])).toBe(3);
  });

  it('keeps a loop that ends where it started straight', () => {
    const side = (from: LatLon, to: LatLon): LatLon[] =>
      Array.from({ length: 20 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / 20, from[1] + ((to[1] - from[1]) * i) / 20] as LatLon);
    const [a, b, c]: LatLon[] = [START, [START[0] + 0.05, START[1]], [START[0] + 0.05, START[1] + 0.05]];
    const points = [...side(a, b), ...side(b, c), ...side(c, a), a];
    expect(waypointInsertIndex(points, [a, b, c, a], points[10])).toBe(1);
    expect(waypointInsertIndex(points, [a, b, c, a], points[30])).toBe(2);
    expect(waypointInsertIndex(points, [a, b, c, a], points[50])).toBe(3);
  });
});
