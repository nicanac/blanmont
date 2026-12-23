import { describe, expect, it } from 'vitest';
import { buildYearReview } from '@/app/lib/year-review';
import {
  COURSE_SAMPLES,
  DUR,
  RIDE_FALL,
  RIDE_RUN,
  buildFilmTimeline,
  buildGrains,
  dayBearing,
  filmChapters,
  grainUnit,
  monthDuration,
  resample,
  rideCourses,
  sceneAt,
  seasonReach,
  toFilmData,
  track,
  type YearFilmData,
} from '@/app/lib/year-film';
import { seasonFixture } from './year-review-fixture';

const review = buildYearReview(seasonFixture(2026));
const data = toFilmData(review);
const timeline = buildFilmTimeline(data);
const empty: YearFilmData = {
  ...data,
  totals: { ...data.totals, rides: 0, attendances: 0, pelotonKm: 0 },
  rides: [],
  courses: [],
  records: [],
  podium: [],
  favourites: [],
  months: data.months.map((m) => ({ ...m, rides: 0, attendance: 0, pelotonKm: 0 })),
};

describe('toFilmData', () => {
  it('keeps what the film shows, with each course once and no member id', () => {
    expect(data.year).toBe(2026);
    expect(data.rides).toHaveLength(review.rides.length);
    expect(data.months).toHaveLength(12);
    expect(data.courses).toHaveLength(Object.keys(review.routes).length);
    expect(JSON.stringify(data)).not.toContain('member_');
    expect(data.podium.length).toBeLessThanOrEqual(3);
    expect(data.favourites.map((f) => f.name)).toEqual(review.favouriteRoutes.map((id) => review.routes[id].name));
  });

  it('names a ride by its course, or by its meeting point without one', () => {
    review.rides.forEach((r, i) => {
      expect(data.rides[i].name).toBe(r.routeId ? review.routes[r.routeId].name : r.location);
      expect(data.rides[i].course === null).toBe(r.routeId === null);
    });
  });

  it('lists the records the season has, in film order', () => {
    expect(data.records.map((r) => r.key)).toEqual(['biggestPeloton', 'toughest', 'longest']);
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

  it('gives a busy month more time and turns the page on a quiet one', () => {
    expect(monthDuration(0)).toBe(DUR.quietMonth);
    expect(monthDuration(4)).toBeGreaterThan(monthDuration(1));
    expect(monthDuration(50)).toBe(DUR.monthMax);
  });

  it('chains the scenes without gaps', () => {
    let t = 0;
    for (const s of timeline.scenes) {
      expect(s.start).toBeCloseTo(t, 2);
      t += s.dur;
    }
    expect(timeline.duration).toBeCloseTo(t, 2);
  });

  it('sends every ride off during its own month, in order, and lands the last one before the records', () => {
    data.rides.forEach((ride, i) => {
      const month = timeline.scenes.find((s) => s.kind === 'month' && s.month === ride.month)!;
      expect(timeline.rideStarts[i]).toBeGreaterThanOrEqual(month.start);
      expect(timeline.rideStarts[i]).toBeLessThan(month.start + month.dur);
      if (i > 0) expect(timeline.rideStarts[i]).toBeGreaterThan(timeline.rideStarts[i - 1]);
    });
    expect(timeline.seasonEnd).toBeGreaterThanOrEqual(timeline.rideStarts.at(-1)! + RIDE_FALL + RIDE_RUN);
  });

  it('stays under two minutes for a season of 120 rides', () => {
    const busy = { ...data, rides: Array.from({ length: 120 }, (_, i) => ({ ...data.rides[0], month: (i % 12) + 1 })) };
    expect(buildFilmTimeline(busy).duration).toBeLessThan(120);
  });

  it('still makes a film from an empty season', () => {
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
    expect(chapters.filter((c) => c.id === 'records')).toHaveLength(1);
    expect(chapters.map((c) => c.start)).toEqual([...chapters.map((c) => c.start)].sort((a, b) => a - b));
    expect(chapters[1].short).toBe('J');
  });
});

describe('track', () => {
  it('passes through its keys, never overshoots, and holds before and after', () => {
    const f = track([
      [0, 0],
      [1, 10],
      [2, 10],
      [3, 4],
    ]);
    expect([f(-1), f(0), f(1), f(2), f(3), f(9)]).toEqual([0, 0, 10, 10, 4, 4]);
    for (let t = 0; t <= 3; t += 0.05) {
      expect(f(t)).toBeGreaterThanOrEqual(-1e-9);
      expect(f(t)).toBeLessThanOrEqual(10 + 1e-9);
    }
  });
});

describe('rideCourses', () => {
  it('samples a line at even distances', () => {
    const flat = Array.from(resample([0, 0, 1, 0, 10, 0], 11));
    flat.filter((_, i) => i % 2 === 0).forEach((x, i) => expect(x).toBeCloseTo(i, 4));
  });

  it('draws a known course in km around Blanmont', () => {
    const courses = rideCourses(data);
    expect(courses).toHaveLength(data.rides.length);
    const [c] = courses;
    expect(c.known).toBe(true);
    expect(c.points).toHaveLength(COURSE_SAMPLES * 2);
    expect(Math.hypot(c.points[0], c.points[1])).toBeLessThan(0.5);
  });

  it('stands a circle of the true length, through Blanmont, for a ride without a course', () => {
    const lost: YearFilmData = { ...data, rides: [{ ...data.rides[0], isoDate: '2026-07-02', distance: 60, course: null }] };
    const [{ points, known }] = rideCourses(lost);
    expect(known).toBe(false);
    let length = 0;
    for (let i = 2; i < points.length; i += 2) length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
    expect(length).toBeCloseTo(60, 0);
    expect(Math.hypot(points[0], points[1])).toBeCloseTo(0, 3);
    expect(Math.hypot(points.at(-2)!, points.at(-1)!)).toBeCloseTo(0, 3);
    // Early July is half a year round: due south, z grows southward.
    expect(dayBearing('2026-07-02', 2026)).toBeCloseTo(Math.PI, 1);
    expect(Math.max(...points.filter((_, i) => i % 2 === 1))).toBeGreaterThan(18);
  });

  it('frames the season between 9 and 60 km around Blanmont', () => {
    const reach = seasonReach(data, rideCourses(data));
    expect(reach).toBeGreaterThanOrEqual(9);
    expect(reach).toBeLessThanOrEqual(60);
    expect(seasonReach(empty, [])).toBeGreaterThan(0);
  });
});

describe('buildGrains', () => {
  it('prints exactly one point per kilometre ridden together', () => {
    const grains = buildGrains(data, 150_000);
    expect(grains.unit).toBe(1);
    expect(grains.count).toBe(data.totals.pelotonKm);
    expect(grains.offsets).toHaveLength(data.rides.length + 1);
    expect(grains.offsets.at(-1)).toBe(grains.count);
  });

  it('shares them out by ride and by rider', () => {
    const { ride, offsets } = buildGrains(data, 150_000);
    data.rides.forEach((r, i) => {
      expect(Math.abs(offsets[i + 1] - offsets[i] - r.riders * r.distance)).toBeLessThanOrEqual(r.riders * r.distance * 0.02 + 2);
      for (let k = offsets[i]; k < offsets[i + 1]; k += 97) {
        expect(ride[4 * k]).toBe(i);
        expect(ride[4 * k + 1]).toBeGreaterThanOrEqual(0);
        expect(ride[4 * k + 1]).toBeLessThanOrEqual(1);
        expect(ride[4 * k + 2]).toBeLessThan(r.riders);
      }
    });
  });

  it('prints one point for several kilometres when the season is too big for the screen', () => {
    expect(grainUnit(80_000, 80_000)).toBe(1);
    expect(grainUnit(80_001, 80_000)).toBe(2);
    expect(grainUnit(300_000, 80_000)).toBe(5);
    expect(grainUnit(700_000, 80_000)).toBe(10);
    expect(buildGrains(data, 5000).count).toBeLessThanOrEqual(5000);
  });

  it('prints nothing for an empty season', () => {
    expect(buildGrains(empty, 1000).count).toBe(0);
  });
});
