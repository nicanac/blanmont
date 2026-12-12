import { describe, it, expect } from 'vitest';
import {
  arrivalHour,
  bearingDeg,
  haversineKm,
  readWind,
  windArrows,
  windMarks,
  windShares,
  type WindMark,
} from '@/app/features/traces/lib/wind-along';
import { windArrowLabel } from '@/app/features/traces/lib/wind-reading';

/** A straight line from Blanmont heading `bearing`, `km` long, one point every 500 m. */
function line(km: number, bearing: number, from: [number, number] = [50.6092, 4.6366]): [number, number][] {
  const steps = Math.round(km / 0.5);
  const dLat = (0.5 / 111.2) * Math.cos((bearing * Math.PI) / 180);
  const dLon = ((0.5 / 111.2) * Math.sin((bearing * Math.PI) / 180)) / Math.cos((from[0] * Math.PI) / 180);
  return Array.from({ length: steps + 1 }, (_, i) => [from[0] + dLat * i, from[1] + dLon * i]);
}

/** Out east for `km`, then back west on the same road. */
function outAndBack(km: number): [number, number][] {
  const out = line(km, 90);
  return [...out, ...out.slice(0, -1).reverse()];
}

describe('wind along a route: geometry', () => {
  it('measures distances and bearings on the sphere', () => {
    const pts = line(10, 90);
    expect(haversineKm(pts[0], pts[pts.length - 1])).toBeCloseTo(10, 0);
    expect(bearingDeg(pts[0], pts[1])).toBeCloseTo(90, 0);
    expect(bearingDeg(pts[1], pts[0])).toBeCloseTo(270, 0);
    const north = line(2, 0);
    expect(bearingDeg(north[0], north[1])).toBeCloseTo(0, 0);
  });

  it('puts a mark every 10 km with the heading of the road there, never on the finish', () => {
    const marks = windMarks(outAndBack(25));
    expect(marks.map((m) => m.km)).toEqual([10, 20, 30, 40]);
    // Out east for the first 25 km, back west after the turn.
    expect(marks.map((m) => m.heading)).toEqual([90, 90, 270, 270]);
  });

  it('puts one mark halfway on a route shorter than one step, and none without a line', () => {
    const marks = windMarks(line(6, 180));
    expect(marks).toHaveLength(1);
    expect(marks[0].km).toBeCloseTo(3, 0);
    expect(marks[0].heading).toBe(180);
    expect(windMarks([])).toEqual([]);
    expect(windMarks([[50.6, 4.6]])).toEqual([]);
    expect(windMarks([[50.6, 4.6], [NaN, 4.6]])).toEqual([]);
  });

  it('counts the arrival hour from a 9:00 start at the club pace', () => {
    expect(arrivalHour(0)).toBe(9);
    expect(arrivalHour(26)).toBe(10);
    expect(arrivalHour(65)).toBe(12);
    expect(arrivalHour(2000)).toBe(23);
  });
});

describe('wind along a route: reading the wind', () => {
  it('reads a wind from where the riders head as headwind, the opposite as tailwind', () => {
    expect(readWind(90, 90, 20)).toEqual({ side: 'face', hand: null, headKmh: 20 });
    expect(readWind(90, 270, 20)).toEqual({ side: 'dos', hand: null, headKmh: -20 });
    expect(readWind(0, 30, 20).side).toBe('face');
    expect(readWind(0, 200, 20).side).toBe('dos');
  });

  it('tells a side wind from the left from one from the right', () => {
    // Heading north: a west wind comes from the left, an east wind from the right.
    expect(readWind(0, 270, 20)).toMatchObject({ side: 'cote', hand: 'gauche', headKmh: 0 });
    expect(readWind(0, 90, 20)).toMatchObject({ side: 'cote', hand: 'droite', headKmh: 0 });
    // Across north: heading 350°, wind from 60° is on the right.
    expect(readWind(350, 60, 20)).toMatchObject({ side: 'cote', hand: 'droite' });
  });

  it('builds the arrows from each mark’s forecast, else the day’s wind, and skips calms', () => {
    const marks: WindMark[] = [
      { km: 10, lat: 50.6, lon: 4.7, heading: 90 },
      { km: 20, lat: 50.6, lon: 4.8, heading: 90 },
      { km: 30, lat: 50.6, lon: 4.7, heading: 270 },
    ];
    const arrows = windArrows(marks, [{ fromDeg: 90, speedKmh: 18.4 }, null, { fromDeg: 0, speedKmh: 0 }], {
      fromDeg: 270,
      speedKmh: 12,
    });
    expect(arrows).toHaveLength(2);
    expect(arrows[0]).toMatchObject({ km: 10, fromDeg: 90, speedKmh: 18, side: 'face', hour: 9 });
    expect(arrows[1]).toMatchObject({ km: 20, fromDeg: 270, speedKmh: 12, side: 'dos', hour: 10 });
    expect(windArrows(marks, null, null)).toEqual([]);
  });

  it('shares the kilometres between face, side and back wind', () => {
    const route = outAndBack(25);
    const arrows = windArrows(windMarks(route), null, { fromDeg: 90, speedKmh: 20 });
    // East wind: out east = in the face, home west = in the back.
    expect(windShares(route, arrows)).toEqual({ face: 25, cote: 0, dos: 25 });
    const north = windArrows(windMarks(route), null, { fromDeg: 0, speedKmh: 20 });
    expect(windShares(route, north)).toEqual({ face: 0, cote: 50, dos: 0 });
    expect(windShares(route, [])).toEqual({ face: 0, cote: 0, dos: 0 });
  });

  it('says in French what an arrow means', () => {
    const [face, side] = windArrows(
      [
        { km: 20, lat: 50.6, lon: 4.6, heading: 225 },
        { km: 40, lat: 50.6, lon: 4.6, heading: 0 },
      ],
      [{ fromDeg: 225, speedKmh: 18 }, { fromDeg: 270, speedKmh: 18 }],
      null
    );
    expect(windArrowLabel(face)).toBe('Km 20 · vers 10 h · vent de sud-ouest, 18 km/h · de face (18 km/h contre)');
    expect(windArrowLabel(side)).toBe('Km 40 · vers 11 h · vent d’ouest, 18 km/h · de côté, par la gauche');
  });
});
