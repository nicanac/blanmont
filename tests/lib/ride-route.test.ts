import { describe, it, expect, vi, beforeEach } from 'vitest';
import polyline from '@mapbox/polyline';

const mocks = vi.hoisted(() => ({ getTrace: vi.fn(), resolveRouteProfile: vi.fn() }));
vi.mock('@/app/lib/firebase/traces', () => ({ getTrace: mocks.getTrace }));
vi.mock('@/app/lib/trace-route', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/trace-route')>()),
  resolveRouteProfile: mocks.resolveRouteProfile,
}));

import { catalogueRoute, loadRideRoute } from '@/app/lib/ride-route';
import { routeWithProfile } from '@/app/lib/trace-route';

const line = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [50.6 + i * 0.001, 4.6 + i * 0.001]);

describe('ride route (QG plate, home cover)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('thins a stored catalogue polyline and keeps its profile', () => {
    const route = catalogueRoute({
      name: 'Boucle',
      distance: 80,
      elevation: 600,
      polyline: polyline.encode(line(1000)),
      elevationProfile: [
        [0, 100],
        [80, 140],
      ],
    });
    expect(route?.distanceKm).toBe(80);
    expect(polyline.decode(route!.polyline)).toHaveLength(300);
    expect(route?.profile).toEqual([
      [0, 100],
      [80, 140],
    ]);
    expect(catalogueRoute({ name: 'x' })).toBeNull();
  });

  it('builds the polyline and elevation line from GeoJSON track points', () => {
    const route = routeWithProfile([
      [
        [4.6, 50.6, 100],
        [4.61, 50.6, 120],
        [4.62, 50.6, 110],
      ],
    ]);
    expect(route?.elevationM).toBe(20);
    expect(route?.distanceKm).toBeGreaterThan(1.3);
    expect(route?.profile).toHaveLength(3);
    expect(routeWithProfile([[[4.6, 50.6]]])).toBeNull();
  });

  it('reads the catalogue trace first, then falls back to the link', async () => {
    mocks.getTrace.mockResolvedValue({ name: 'Boucle', distance: 80, polyline: polyline.encode(line(3)) });
    const fromCatalogue = await loadRideRoute({ gpxUrl: 'https://connect.garmin.com/modern/course/1', traceId: 't1' });
    expect(fromCatalogue?.name).toBe('Boucle');
    expect(mocks.resolveRouteProfile).not.toHaveBeenCalled();

    mocks.getTrace.mockResolvedValue(null);
    mocks.resolveRouteProfile.mockResolvedValue({ distanceKm: 70, polyline: 'abc', profile: [] });
    const fromLink = await loadRideRoute({ gpxUrl: 'https://connect.garmin.com/modern/course/1', traceId: 't1' });
    expect(fromLink?.distanceKm).toBe(70);
    expect(mocks.resolveRouteProfile).toHaveBeenCalledWith('https://connect.garmin.com/modern/course/1');
  });

  it('has no route for a ride without a trace, and never throws', async () => {
    expect(await loadRideRoute({})).toBeNull();
    mocks.resolveRouteProfile.mockRejectedValue(new Error('boom'));
    expect(await loadRideRoute({ gpxUrl: 'https://example.org/a.gpx' })).toBeNull();
  });
});
