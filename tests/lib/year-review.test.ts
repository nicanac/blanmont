import { describe, expect, it } from 'vitest';
import polyline from '@mapbox/polyline';
import {
  MAX_PATH_POINTS,
  buildYearReview,
  courseName,
  defaultReviewYear,
  frenchDay,
  isReviewYear,
  pathCentre,
  sheetPath,
  withGpsCourses,
} from '@/app/lib/year-review';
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
    expect(frenchDay('2026-08-01')).toBe('1er août');
    expect(frenchDay('2026-08-11')).toBe('11 août');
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
    expect(review.rides[toughest!.ride].elevation).toBe(Math.max(...review.rides.filter((r) => r.routeId).map((r) => r.elevation)));
  });

  it('gives no climbing record to a ride whose climb is only estimated', () => {
    const untraced = buildYearReview({ ...data, traces: [] });
    expect(untraced.rides.some((r) => r.elevation > 0)).toBe(true);
    expect(untraced.records.toughest).toBeNull();
    expect(untraced.records.longest).not.toBeNull();
  });

  it('orders favourite courses by rides and rates only this season', () => {
    const counts = review.favouriteRoutes.map((id) => review.routes[id].rides);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(counts.every((n) => n > 1)).toBe(true);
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

describe('courseName', () => {
  it.each([
    ['Copie de TOUR DE THUDINIE FFBC 2026 133 KMS 1343 m-15556897-25152540', 'TOUR DE THUDINIE FFBC 2026'],
    ['La bleue 124 2026-23785558', 'La bleue 124 2026'],
    ['116k Minsart 2026', 'Minsart 2026'],
    ['NordEst Tirlemont 105km', 'NordEst Tirlemont'],
    ['GR 53 Meerdael', 'GR 53 Meerdael'],
    ['Saint-Nicolas 2026', 'Saint-Nicolas 2026'],
    ['Les 3 vallées', 'Les 3 vallées'],
    ['100 km', '100 km'],
  ])('%s reads « %s »', (raw, name) => {
    expect(courseName(raw)).toBe(name);
  });
});

describe('withGpsCourses', () => {
  const review = buildYearReview(seasonFixture(2026));

  it('gives an untraced ride the GPS course of its day, outside the catalog counts', () => {
    const untraced = review.rides.findIndex((r) => !r.routeId);
    const base = untraced >= 0 ? review : { ...review, rides: review.rides.map((r, i) => (i === 0 ? { ...r, routeId: null } : r)) };
    const index = untraced >= 0 ? untraced : 0;
    const ride = base.rides[index];
    const points = loopCourse(1, 8, 0, 60);
    const next = withGpsCourses(base, new Map([[ride.isoDate, points]]));
    const id = next.rides[index].routeId!;
    expect(id).toBe(`gps-${ride.isoDate}`);
    expect(next.routes[id].source).toBe('gps');
    expect(next.routes[id].path.length).toBe(120);
    expect(next.favouriteRoutes).toEqual(base.favouriteRoutes);
    expect(next.totals.courses).toBe(base.totals.courses);
  });

  it('never replaces a catalog course', () => {
    const traced = review.rides.find((r) => r.routeId)!;
    const next = withGpsCourses(review, new Map([[traced.isoDate, loopCourse(2, 6, 0, 30)]]));
    expect(next.rides.find((r) => r.isoDate === traced.isoDate)!.routeId).toBe(traced.routeId);
  });
});

