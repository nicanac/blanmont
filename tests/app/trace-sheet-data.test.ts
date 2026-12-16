import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getRideWeather, fetchWindAlong, getFeedbackForTrace, getMembers, getCalendarEvents, getPhotoAlbums } =
  vi.hoisted(() => ({
    getRideWeather: vi.fn(),
    fetchWindAlong: vi.fn(),
    getFeedbackForTrace: vi.fn(),
    getMembers: vi.fn(),
    getCalendarEvents: vi.fn(async (): Promise<unknown[]> => []),
    getPhotoAlbums: vi.fn(async (): Promise<unknown[]> => []),
  }));

vi.mock('@/app/lib/weather', () => ({ getRideWeather, fetchWindAlong }));
vi.mock('@/app/lib/firebase', () => ({ getFeedbackForTrace, getMembers, getCalendarEvents, getPhotoAlbums }));

import {
  NO_WIND,
  decodeRoute,
  loadRouteWind,
  loadTraceLinks,
  loadTraceReviews,
  todayBrusselsIso,
} from '@/app/traces/[id]/sheet-data';

/** A straight line north of Blanmont, about 33 km: three wind marks. */
const ROUTE: [number, number][] = Array.from({ length: 31 }, (_, i) => [50.62 + i * 0.01, 4.64]);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Route sheet data: today in Brussels and the route points', () => {
  it('reads the day in Brussels, not in UTC', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T23:30:00Z')); // already the 17th in Brussels
    expect(todayBrusselsIso()).toBe('2026-12-17');
    vi.useRealTimers();
  });

  it('decodes a polyline and gives nothing for a missing or broken one', () => {
    expect(decodeRoute('_p~iF~ps|U_ulLnnqC')).toHaveLength(2);
    expect(decodeRoute(undefined)).toEqual([]);
  });
});

describe('loadRouteWind (streamed over the map)', () => {
  it('reads the wind at every mark and the kilometres per side', async () => {
    getRideWeather.mockResolvedValue({ isAvailable: true, windSpeed: 21.6, windDirection: 179.6, windCardinal: 'S' });
    fetchWindAlong.mockImplementation(async (points: unknown[]) => points.map(() => ({ fromDeg: 180, speedKmh: 20 })));
    const reading = await loadRouteWind(ROUTE, '2026-12-16');
    expect(reading.wind).toEqual({ speed: 22, direction: 180, cardinal: 'S' });
    expect(reading.arrows.length).toBeGreaterThan(0);
    // Riding north into a south wind: in the back the whole way.
    expect(reading.shares?.dos).toBeGreaterThan(0);
    expect(reading.shares?.face).toBe(0);
  });

  it('never rejects: a failed forecast is a map without wind', async () => {
    getRideWeather.mockRejectedValue(new Error('Open-Meteo down'));
    fetchWindAlong.mockRejectedValue(new Error('Open-Meteo down'));
    await expect(loadRouteWind(ROUTE, '2026-12-16')).resolves.toEqual(NO_WIND);
  });

  it('keeps the day’s wind at Blanmont when the along-route forecast is missing', async () => {
    getRideWeather.mockResolvedValue({ isAvailable: true, windSpeed: 12, windDirection: 90, windCardinal: 'E' });
    fetchWindAlong.mockResolvedValue(null);
    const reading = await loadRouteWind([], '2026-12-16');
    expect(reading.wind).toEqual({ speed: 12, direction: 90, cardinal: 'E' });
    expect(reading.arrows).toEqual([]);
    expect(reading.shares).toBeNull();
    // No route, no marks: the along-route forecast is not even asked.
    expect(fetchWindAlong).not.toHaveBeenCalled();
  });
});

describe('loadTraceReviews (streamed into the reviews and the form)', () => {
  it('averages the ratings and lays the member’s current photo over each review (#528)', async () => {
    getFeedbackForTrace.mockResolvedValue([
      { id: 'f1', traceId: 't', memberId: 'm1', memberName: 'Ancien nom', memberPhotoUrl: 'https://x/old.jpg', rating: 5 },
      { id: 'f2', traceId: 't', memberId: 'm2', memberName: 'Sans fiche', rating: 4 },
    ]);
    getMembers.mockResolvedValue([{ id: 'm1', name: 'Nicolas', photoUrl: 'https://x/new.jpg' }]);
    const { average, authors, feedback } = await loadTraceReviews('t');
    expect(average).toBe(4.5);
    expect(feedback).toHaveLength(2);
    expect(authors).toEqual({
      m1: { name: 'Nicolas', photoUrl: 'https://x/new.jpg' },
      m2: { name: 'Sans fiche' },
    });
  });

  it('does not read the members when nobody reviewed the trace', async () => {
    getFeedbackForTrace.mockResolvedValue([]);
    await expect(loadTraceReviews('t')).resolves.toEqual({ feedback: [], authors: {}, average: null });
    expect(getMembers).not.toHaveBeenCalled();
  });
});

describe('loadTraceLinks (streamed into the rides and the albums)', () => {
  it('reads the calendar and the gallery together', async () => {
    const links = await loadTraceLinks({ id: 't', name: 'Boucle' } as never, '2026-12-16');
    expect(getCalendarEvents).toHaveBeenCalledOnce();
    expect(getPhotoAlbums).toHaveBeenCalledOnce();
    expect(links.rides).toEqual({ upcoming: [], past: [] });
    expect(links.albums).toEqual({ linked: [], suggested: [] });
  });
});
