import { describe, expect, it } from 'vitest';
import polyline from '@mapbox/polyline';
import {
  MAX_PATH_POINTS,
  buildYearReview,
  defaultReviewYear,
  frenchDay,
  isReviewYear,
  pathCentre,
  sheetPath,
} from '@/app/lib/year-review';
import { buildStorySteps, sceneShot } from '@/app/lib/year-review-story';
import { computeClubStatistics } from '@/app/lib/clubStatistics';
import { loopCourse, seasonFixture } from './year-review-fixture';

describe('sheetPath', () => {
  it('projects Blanmont to the sheet centre and keeps start and end', () => {
    const points = loopCourse(0, 10, 0, 500);
    const path = sheetPath(polyline.encode(points))!;
    expect(path.length / 2).toBeLessThanOrEqual(MAX_PATH_POINTS + 1);
    expect(path[0]).toBeCloseTo(50, 0);
    expect(path[1]).toBeCloseTo(50, 0);
    expect(path[path.length - 2]).toBeCloseTo(50, 0);
    // Heading north: the loop climbs the sheet (y decreases), about 10 km = 31 % of 32 km.
    const minY = Math.min(...path.filter((_, i) => i % 2 === 1));
    expect(minY).toBeLessThan(25);
    expect(minY).toBeGreaterThan(15);
  });

  it('returns null for missing, broken or single-point courses', () => {
    expect(sheetPath(undefined)).toBeNull();
    expect(sheetPath('')).toBeNull();
    expect(sheetPath(polyline.encode([[50.6, 4.6]]))).toBeNull();
  });

  it('keeps every point of a short course', () => {
    const points = loopCourse(1, 5, 0, 20);
    expect(sheetPath(polyline.encode(points))!.length).toBe(40);
  });
});

describe('pathCentre', () => {
  it('clamps a course off the sheet back inside it', () => {
    expect(pathCentre([150, 150, 160, 170])).toEqual({ x: 95, y: 95 });
    expect(pathCentre([])).toEqual({ x: 50, y: 50 });
  });
});

describe('dates and years', () => {
  it('prints Brussels days in French', () => {
    expect(frenchDay('2026-06-14')).toBe('14 juin');
    expect(frenchDay('not-a-date')).toBe('not-a-date');
  });

  it('tells last season in January only', () => {
    expect(defaultReviewYear(new Date('2027-01-15T12:00:00Z'))).toBe(2026);
    expect(defaultReviewYear(new Date('2026-12-13T12:00:00Z'))).toBe(2026);
  });

  it('accepts four-digit years from 2015 to the current one', () => {
    const now = new Date('2026-12-13T12:00:00Z');
    expect(isReviewYear('2026', now)).toBe(true);
    expect(isReviewYear('2015', now)).toBe(true);
    expect(isReviewYear('2027', now)).toBe(false);
    expect(isReviewYear('2014', now)).toBe(false);
    expect(isReviewYear('26', now)).toBe(false);
    expect(isReviewYear('2026a', now)).toBe(false);
  });
});

describe('buildYearReview', () => {
  const data = seasonFixture(2026);
  const review = buildYearReview(data);
  const stats = computeClubStatistics({ ...data, selectedYear: '2026' });

  it('tells the same totals as the admin statistics', () => {
    expect(review.totals.rides).toBe(stats.telemetry.officialRidesCount);
    expect(review.totals.attendances).toBe(stats.telemetry.totalAttendances);
    expect(review.totals.pelotonKm).toBe(Math.round(stats.telemetry.totalPelotonKm));
    expect(review.totals.rides).toBeGreaterThan(25);
  });

  it('lists the rides in date order, each on its catalog course', () => {
    const dates = review.rides.map((r) => r.isoDate);
    expect(dates).toEqual([...dates].sort());
    expect(review.rides.every((r) => r.routeId && review.routes[r.routeId])).toBe(true);
    const ridden = Object.values(review.routes).reduce((sum, r) => sum + r.rides, 0);
    expect(ridden).toBe(review.rides.length);
    expect(review.totals.courses).toBe(Object.keys(review.routes).length);
  });

  it('points each record at the ride that holds it', () => {
    const { biggestPeloton, longest, toughest } = review.records;
    expect(review.rides[biggestPeloton!.ride].riders).toBe(Math.max(...review.rides.map((r) => r.riders)));
    expect(review.rides[longest!.ride].distance).toBe(Math.max(...review.rides.map((r) => r.distance)));
    expect(review.rides[toughest!.ride].elevation).toBe(Math.max(...review.rides.map((r) => r.elevation)));
  });

  it('orders favourite courses by rides and rates only this season', () => {
    const counts = review.favouriteRoutes.map((id) => review.routes[id].rides);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(review.topRated.length).toBeLessThanOrEqual(3);
    const lastYear = buildYearReview({ ...data, year: 2025 });
    expect(lastYear.topRated).toEqual([]);
    expect(lastYear.totals.rides).toBe(0);
    expect(lastYear.records.biggestPeloton).toBeNull();
  });

  it('marks the busiest month', () => {
    const peak = review.months.find((m) => m.index === review.peakMonth)!;
    expect(peak.attendance).toBe(Math.max(...review.months.map((m) => m.attendance)));
  });

  it('leaves a ride without a drawable course off the sheet, still counted', () => {
    const broken = { ...data, traces: data.traces.map((t) => ({ ...t, polyline: undefined })) };
    const r = buildYearReview(broken);
    expect(r.totals.rides).toBe(review.totals.rides);
    expect(Object.keys(r.routes)).toHaveLength(0);
    expect(r.rides.every((ride) => ride.routeId === null)).toBe(true);
  });
});

describe('story', () => {
  const review = buildYearReview(seasonFixture(2026));
  const steps = buildStorySteps(review);

  it('opens on the intro, tells every month with rides, ends on next season', () => {
    expect(steps[0].kind).toBe('intro');
    expect(steps.at(-1)!.kind).toBe('end');
    const months = steps.filter((s) => s.kind === 'month').map((s) => (s.kind === 'month' ? s.month : 0));
    expect(months).toEqual(review.months.filter((m) => m.rides > 0).map((m) => m.index));
    expect(steps.filter((s) => s.kind === 'record')).toHaveLength(3);
  });

  it('inks the season month by month, never backwards', () => {
    let last = -1;
    steps.forEach((_, i) => {
      for (const t of [0, 0.5, 1]) {
        const shot = sceneShot(review, steps, i, t);
        expect(shot.revealed).toBeGreaterThanOrEqual(last);
        last = shot.revealed;
      }
    });
    expect(last).toBe(review.rides.length);
    expect(sceneShot(review, steps, 0, 0).revealed).toBe(0);
  });

  it('frames the record course and the favourites', () => {
    const recordIndex = steps.findIndex((s) => s.kind === 'record');
    const step = steps[recordIndex];
    const shot = sceneShot(review, steps, recordIndex, 0.5);
    if (step.kind !== 'record') throw new Error('expected a record step');
    expect(shot.highlight).toEqual([review.rides[step.ride].routeId]);
    const routesIndex = steps.findIndex((s) => s.kind === 'routes');
    expect(sceneShot(review, steps, routesIndex, 0).highlight).toEqual(review.favouriteRoutes);
  });

  it('clamps out-of-range positions', () => {
    expect(() => sceneShot(review, steps, -3, -1)).not.toThrow();
    expect(sceneShot(review, steps, 999, 4).revealed).toBe(review.rides.length);
  });
});

describe('season ribbons', async () => {
  const { buildSeasonRibbons, drawCount } = await import('@/app/annee/[year]/season-ribbons');
  const review = buildYearReview(seasonFixture(2026));
  const flat = {
    heightAt: () => 0,
    toWorld: (x: number, y: number) => ({ x: (x / 100 - 0.5) * 10, z: (y / 100 - 0.5) * 10 }),
    sheet: 10,
  };
  const ribbons = buildSeasonRibbons(review, flat, 0.03);

  it('lays the rides end to end, one strip each', () => {
    expect(ribbons.starts).toHaveLength(review.rides.length);
    expect(ribbons.starts[0]).toBe(0);
    ribbons.starts.forEach((start, i) => {
      expect(ribbons.ends[i]).toBeGreaterThan(start);
      if (i > 0) expect(start).toBe(ribbons.ends[i - 1]);
    });
    expect(ribbons.geometry.index!.count).toBe(ribbons.ends.at(-1));
  });

  it('draws whole triangles up to the reveal point', () => {
    expect(drawCount(ribbons, 0)).toBe(0);
    expect(drawCount(ribbons, 1)).toBe(ribbons.ends[0]);
    const half = drawCount(ribbons, 2.5);
    expect(half % 6).toBe(0);
    expect(half).toBeGreaterThan(ribbons.ends[1]);
    expect(half).toBeLessThan(ribbons.ends[2]);
    expect(drawCount(ribbons, review.rides.length + 3)).toBe(ribbons.ends.at(-1));
  });
});
