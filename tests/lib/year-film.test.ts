import { describe, expect, it } from 'vitest';
import { buildYearReview } from '@/app/lib/year-review';
import {
  DUR,
  buildFilmTimeline,
  cameraAt,
  cameraKeys,
  filmChapters,
  recordFocusAt,
  sceneAt,
  stageFor,
  stageLayout,
  toFilmData,
  type YearFilmData,
} from '@/app/lib/year-film';
import { KNOTS, ROUTE, STOPS, dayKnot, lengthAtKnot, pointAtLength, sheetMarkup } from '@/app/lib/year-film-sheet';
import { seasonFixture } from './year-review-fixture';

const review = buildYearReview(seasonFixture(2026));
const data = toFilmData(review);
const timeline = buildFilmTimeline(data);

describe('toFilmData', () => {
  it('keeps what the film shows and drops course geometry', () => {
    expect(data.year).toBe(2026);
    expect(data.rides).toHaveLength(review.rides.length);
    expect(data.months).toHaveLength(12);
    expect(JSON.stringify(data)).not.toContain('"path"');
    expect(data.podium.length).toBeLessThanOrEqual(3);
    expect(data.favourites.map((f) => f.name)).toEqual(review.favouriteRoutes.map((id) => review.routes[id].name));
  });

  it('names a ride by its course, or by its meeting point without one', () => {
    review.rides.forEach((r, i) => {
      const expected = r.routeId ? review.routes[r.routeId].name : r.location;
      expect(data.rides[i].name).toBe(expected);
    });
  });

  it('lists the records the season has, in film order', () => {
    expect(data.records.map((r) => r.key)).toEqual(['biggestPeloton', 'longest', 'toughest'].filter((k) => review.records[k as 'longest']));
  });
});

describe('buildFilmTimeline', () => {
  it('plays the departure, twelve months, the records, the Carré Vert, the courses and the arrival', () => {
    const kinds = timeline.scenes.map((s) => s.kind);
    expect(kinds[0]).toBe('depart');
    expect(kinds.filter((k) => k === 'month')).toHaveLength(12);
    expect(kinds.at(-1)).toBe('arrivee');
    expect(kinds.indexOf('carre')).toBeGreaterThan(kinds.lastIndexOf('month'));
  });

  it('opens a sheet only for months with rides, and passes the others quickly', () => {
    for (const s of timeline.scenes) {
      if (s.kind !== 'month') continue;
      const rides = data.months[s.month - 1].rides;
      expect(s.open).toBe(rides > 0);
      expect(s.dur).toBe(rides > 0 ? DUR.month : DUR.quietMonth);
    }
  });

  it('chains the scenes without gaps and rides home after December', () => {
    let t = 0;
    for (const s of timeline.scenes) {
      expect(s.start).toBeCloseTo(t, 3);
      t += s.dur;
    }
    expect(timeline.duration).toBeCloseTo(t, 3);
    const december = timeline.scenes.find((s) => s.kind === 'month' && s.month === 12)!;
    expect(timeline.homeAt).toBeCloseTo(december.start + december.dur, 3);
  });

  it('still makes a film from an empty season', () => {
    const empty: YearFilmData = { ...data, rides: [], records: [], podium: [], favourites: [], topRated: [], months: data.months.map((m) => ({ ...m, rides: 0 })) };
    const t = buildFilmTimeline(empty);
    expect(t.scenes.map((s) => s.kind)).toEqual(['depart', ...Array(12).fill('month'), 'arrivee']);
  });
});

describe('sceneAt and chapters', () => {
  it('finds the scene playing and the time inside it', () => {
    const third = timeline.scenes[3];
    const at = sceneAt(timeline, third.start + 0.5);
    expect(at.scene).toBe(third);
    expect(at.local).toBeCloseTo(0.5);
    expect(sceneAt(timeline, timeline.duration + 10).scene.kind).toBe('arrivee');
  });

  it('offers one chapter per month and one for the records', () => {
    const chapters = filmChapters(timeline, data);
    expect(chapters.filter((c) => c.id.startsWith('m'))).toHaveLength(12);
    expect(chapters.filter((c) => c.id === 'records')).toHaveLength(data.records.length > 0 ? 1 : 0);
    expect(chapters.map((c) => c.start)).toEqual([...chapters.map((c) => c.start)].sort((a, b) => a - b));
    expect(chapters[1].short).toBe('J');
  });
});

describe('camera', () => {
  const stop = (k: number): [number, number] => STOPS[k];
  const keys = cameraKeys(timeline, stop, () => [100, 100], [3000, 1950]);

  it('opens on the whole sheet and lands on each open month with its sheet beside it', () => {
    expect(cameraAt(keys, 0, 0.25)).toMatchObject({ x: 3000, y: 1950, z: 0.25 });
    const march = timeline.scenes.find((s) => s.kind === 'month' && s.open)!;
    const cam = cameraAt(keys, march.start + 3, 0.25);
    expect(cam.x).toBeCloseTo(STOPS[(march as { month: number }).month][0], 0);
    expect(cam.side).toBeCloseTo(1, 3);
  });

  it('reaches each record before its chip comes in', () => {
    for (const s of timeline.scenes) {
      if (s.kind !== 'record') continue;
      const at = recordFocusAt(s);
      expect(at).toBeGreaterThan(s.start);
      expect(at).toBeLessThan(s.start + s.dur);
      expect(cameraAt(keys, at, 0.25)).toMatchObject({ x: 100, y: 100 });
    }
  });

  it('ends on the whole loop', () => {
    expect(cameraAt(keys, timeline.duration, 0.2).z).toBeCloseTo(0.2, 5);
  });
});

describe('stage', () => {
  it('is 16:9 on a wide screen and a phone column on a narrow one', () => {
    expect(stageFor(1920, 1080)).toEqual({ w: 1920, scale: 1 });
    expect(stageFor(375, 700).w).toBe(720);
    expect(stageFor(1600, 700).w).toBe(1920);
  });

  it('opens sheets beside the map when wide, below it when narrow', () => {
    const wide = stageLayout(1920);
    expect(wide.narrow).toBe(false);
    expect(wide.panel.x + wide.panel.w).toBeLessThanOrEqual(1920);
    expect(wide.side.x).toBeLessThan(wide.panel.x);
    const narrow = stageLayout(720);
    expect(narrow.narrow).toBe(true);
    expect(narrow.side.y).toBeLessThan(narrow.panel.y);
  });
});

describe('sheet', () => {
  it('places the year on the loop: Blanmont on 1 January, each month at its stop, home on 31 December', () => {
    expect(dayKnot('2026-01-01', 2026)).toBeLessThan(0.1);
    expect(dayKnot('2026-03-16', 2026)).toBeCloseTo(3, 0);
    expect(dayKnot('2026-12-31', 2026)).toBeGreaterThan(12.5);
    expect(dayKnot('2026-12-31', 2026)).toBeLessThanOrEqual(KNOTS);
    expect(dayKnot('2026-06-01', 2026)).toBeLessThan(dayKnot('2026-06-20', 2026));
  });

  it('measures the road knot by knot, and closes the loop', () => {
    for (let k = 1; k <= KNOTS; k++) expect(lengthAtKnot(k)).toBeGreaterThan(lengthAtKnot(k - 1));
    expect(lengthAtKnot(KNOTS)).toBeCloseTo(ROUTE.total, 3);
    const home = pointAtLength(ROUTE.total);
    expect(home[0]).toBeCloseTo(STOPS[0][0], 3);
    expect(home[1]).toBeCloseTo(STOPS[0][1], 3);
  });

  it('draws the same sheet every time', () => {
    expect(sheetMarkup('a')).toBe(sheetMarkup('a'));
    expect(sheetMarkup('a')).toContain('id="a-grid"');
  });
});
