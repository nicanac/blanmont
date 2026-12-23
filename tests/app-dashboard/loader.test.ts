import { afterEach, beforeEach, describe, expect, it, vi, beforeAll, afterAll } from 'vitest';

/**
 * loadAppDashboardSections (app/lib/home-sections.ts): loads only what the chosen blocks need, and
 * never the members-only blocks for a guest (#252).
 */

const firebase = vi.hoisted(() => ({
  getBlogPosts: vi.fn(async () => [{ id: 'post-1' }]),
  getActiveWeekendPoll: vi.fn(async () => ({ id: 'poll-1', weekendIsoDate: '2026-12-05' })),
  getCalendarEvents: vi.fn(async () => [{ id: 'evt-1', isoDate: '2026-12-05', departure: '13h00' }]),
  getHeroSettings: vi.fn(async () => ({ slides: [{ id: 's1' }] })),
  getPollResponses: vi.fn(async () => [{ memberId: 'member_42', slots: [] }]),
  getLeaderboardEntries: vi.fn(async () => []),
  getAllAttendance: vi.fn(async () => [
    { eventId: 'e1', isoDate: '2026-03-07', members: { member_42: {} } },
    // Ticked on the Carré Vert page: stored under the leaderboard id.
    { eventId: 'e0', isoDate: '2025-03-08', members: { entry_julie: { name: 'Julie Martin' } } },
  ]),
  getMemberCotisation: vi.fn(async () => ({ status: 'paid', paidAt: '2026-01-16' })),
  getMembers: vi.fn(async () => [{ id: 'member_42', name: 'Julie Martin' }]),
  getPhotoAlbums: vi.fn(async () => [{ id: 'a1', photoCount: 12 }]),
}));
const withTraceRoutes = vi.hoisted(() => vi.fn(async (traces: unknown[]) => traces.map((t) => ({ ...(t as object), route: null }))));

vi.mock('@/app/lib/firebase', () => firebase);
vi.mock('@/app/lib/firebase/calendar', () => ({
  getNextScheduledRide: vi.fn(() => ({ isoDate: '2026-12-05', departure: '13h00', isCustomEvent: false })),
}));
vi.mock('@/app/lib/weather', () => ({ getRideWeather: vi.fn(async () => null) }));
vi.mock('@/app/lib/firebase/group-settings', () => ({ getCachedGroupSettings: vi.fn(async () => ({ groups: [] })) }));
vi.mock('@/app/lib/groupSummary', () => ({ groupSummaryText: vi.fn(() => 'GR1 & VTT') }));
vi.mock('@/app/lib/trace-route', () => ({ withTraceRoutes }));
const loadRideRoute = vi.hoisted(() => vi.fn(async () => ({ distanceKm: 80, polyline: 'abc', profile: [] })));
vi.mock('@/app/lib/ride-route', () => ({ loadRideRoute }));
vi.mock('@/app/lib/poll-share', () => ({ weekendTraces: vi.fn(() => [{ eventId: 'evt-1', index: 0, url: 'https://x/1.gpx' }]) }));

import { loadAppDashboardSections } from '@/app/lib/home-sections';

// The fixtures are paid for 2026: read them in 2026, whatever the day the suite runs.
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T10:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const member = { id: 'member_42', name: 'Julie Martin' } as never;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('loadAppDashboardSections', () => {
  it('loads only the poll for a dashboard with only the vote', async () => {
    const sections = await loadAppDashboardSections(['sondage'], member);
    expect(Object.keys(sections)).toEqual(['sondage']);
    expect(sections.sondage?.hasVoted).toBe(true);
    expect(firebase.getActiveWeekendPoll).toHaveBeenCalledOnce();
    expect(firebase.getPollResponses).toHaveBeenCalledWith('poll-1');
    for (const fn of ['getCalendarEvents', 'getHeroSettings', 'getBlogPosts', 'getPhotoAlbums', 'getLeaderboardEntries', 'getAllAttendance', 'getMembers'] as const) {
      expect(firebase[fn]).not.toHaveBeenCalled();
    }
  });

  it('builds every block, in any order, for a member', async () => {
    const sections = await loadAppDashboardSections(
      ['photos', 'pass', 'carre-vert', 'traces', 'calendrier', 'sondage', 'depart', 'actualites'],
      member
    );
    expect(Object.keys(sections).sort()).toEqual(
      ['actualites', 'calendrier', 'carre-vert', 'depart', 'pass', 'photos', 'sondage', 'traces'].sort()
    );
    expect(sections.pass).toMatchObject({
      memberName: 'Julie Martin',
      cotisationStatus: 'paid',
      cotisationPaidAt: '2026-01-16',
      attendance: { current: 1, previous: 1 },
    });
    expect(firebase.getMemberCotisation).toHaveBeenCalledWith('member_42');
    expect(sections.traces?.traces).toHaveLength(1);
    expect(sections.photos?.photoCount).toBe(12);
    expect(sections.depart?.groupNames).toBe('GR1 & VTT');
  });

  it('never loads traces or the pass for a guest, even if asked', async () => {
    const sections = await loadAppDashboardSections(['traces', 'pass', 'calendrier'], null);
    expect(sections.traces).toBeUndefined();
    expect(sections.pass).toBeUndefined();
    expect(firebase.getMemberCotisation).not.toHaveBeenCalled();
    expect(firebase.getAllAttendance).not.toHaveBeenCalled();
    expect(withTraceRoutes).not.toHaveBeenCalled();
    expect(firebase.getActiveWeekendPoll).not.toHaveBeenCalled();
    expect(sections.calendrier).toBeDefined();
  });

  it('puts the next ride’s route on the cover for a member only (#252)', async () => {
    const forMember = await loadAppDashboardSections(['depart', 'calendrier'], member);
    expect(forMember.depart?.route).toEqual({ distanceKm: 80, polyline: 'abc', profile: [] });
    expect(forMember.calendrier?.season?.weeks.length).toBeGreaterThanOrEqual(52);

    loadRideRoute.mockClear();
    const forGuest = await loadAppDashboardSections(['depart'], null);
    expect(forGuest.depart?.route).toBeNull();
    expect(loadRideRoute).not.toHaveBeenCalled();
  });

  it('a guest has not voted', async () => {
    const sections = await loadAppDashboardSections(['sondage'], null);
    expect(sections.sondage?.hasVoted).toBe(false);
  });
});
