/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type React from 'react';

const { getSessionUser, withTraceRoutes, loadSaturdayRideVoteData } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  withTraceRoutes: vi.fn(async (traces: unknown[]) =>
    traces.map((t) => ({ ...(t as object), route: null }))
  ),
  loadSaturdayRideVoteData: vi.fn(async () => ({
    enabled: true,
    activeRides: [] as unknown[],
    traces: [],
    votes: [],
    candidateMeta: {},
  })),
}));

vi.mock('@/app/lib/firebase', () => ({
  getActiveWeekendPoll: vi.fn(async () => ({ id: 'p1', weekendIsoDate: '2026-11-28' })),
  getPollResponses: vi.fn(async () => [
    {
      id: 'r1',
      pollId: 'p1',
      memberId: 'm1',
      memberName: 'Laurent Vanbelle',
      memberPhotoUrl: 'https://res.cloudinary.com/x/laurent.jpg',
      slots: ['sat-pm'],
      groupChoice: 'Groupe A',
      comment: 'En retard',
      updatedAt: '2026-11-27T10:00:00Z',
    },
  ]),
  getMembers: vi.fn(async () => []),
}));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents: vi.fn(async () => []) }));
vi.mock('@/app/lib/poll-share', async (importActual) => ({
  ...(await importActual<typeof import('@/app/lib/poll-share')>()),
  weekendTraces: vi.fn(() => [{ url: 'https://connect.garmin.com/modern/course/1' }]),
}));
vi.mock('@/app/lib/trace-route', () => ({
  withTraceRoutes,
  canDrawTraceRoute: (url: string) => url.includes('garmin.com'),
}));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser }));
vi.mock('@/app/lib/saturday-ride-loader', () => ({ loadSaturdayRideVoteData }));
vi.mock('@/app/features/sondage/components/WeekendPollView', () => ({ default: () => null }));
vi.mock('@/app/features/saturday-ride/components/SaturdayRideSession', () => ({
  default: ({ ride }: { ride: { id: string } }) => <p>vote {ride.id}</p>,
}));

import { render } from '@testing-library/react';
import SondagePage from '@/app/sondage/page';
import SaturdayVoteSlot from '@/app/features/sondage/components/SaturdayVoteSlot';
import { getMembers } from '@/app/lib/firebase';
import { weekendTraces } from '@/app/lib/poll-share';

/** Props the page hands to WeekendPollView. */
interface ViewProps {
  traces: Record<string, unknown>[];
  traceRoutes: Promise<Record<string, unknown>[]> | null;
  responses: Record<string, unknown>[];
  saturdayVote: React.ReactElement<{ children: React.ReactElement<Record<string, unknown>> }>;
}

async function viewProps(): Promise<ViewProps> {
  const page = (await SondagePage()) as React.ReactElement<{ children: React.ReactElement<ViewProps> }>;
  return page.props.children.props;
}

describe('SondagePage weekend traces (#252)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends no trace to a guest', async () => {
    getSessionUser.mockResolvedValue(null);
    expect((await viewProps()).traces).toEqual([]);
    expect(withTraceRoutes).not.toHaveBeenCalled();
  });

  it('sends the weekend traces to a signed-in member', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    expect((await viewProps()).traces).toHaveLength(1);
  });
});

describe('SondagePage streams the trace maps (slow Garmin / Komoot)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders without waiting for the maps: links at once, routes as a promise', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    // Garmin never answers: the page must still render.
    withTraceRoutes.mockReturnValueOnce(new Promise(() => {}));
    const props = await viewProps();
    expect(props.traces).toEqual([
      { url: 'https://connect.garmin.com/modern/course/1', drawable: true },
    ]);
    expect(props.traceRoutes).toBeInstanceOf(Promise);
  });

  it('hands the resolved routes to the view through the promise', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    const routes = await (await viewProps()).traceRoutes;
    expect(routes).toEqual([
      { url: 'https://connect.garmin.com/modern/course/1', drawable: true, route: null },
    ]);
  });

  it('keeps the links when resolving the routes fails', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    withTraceRoutes.mockRejectedValueOnce(new Error('boom'));
    const routes = await (await viewProps()).traceRoutes;
    expect(routes).toEqual([{ url: 'https://connect.garmin.com/modern/course/1', drawable: true }]);
  });

  it('starts no map work when no trace link can be drawn (Strava)', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    vi.mocked(weekendTraces).mockReturnValueOnce([
      { url: 'https://www.strava.com/routes/1' } as ReturnType<typeof weekendTraces>[number],
    ]);
    const props = await viewProps();
    expect(props.traces).toEqual([{ url: 'https://www.strava.com/routes/1', drawable: false }]);
    expect(props.traceRoutes).toBeNull();
    expect(withTraceRoutes).not.toHaveBeenCalled();
  });

  it('gives a guest neither traces nor map work', async () => {
    getSessionUser.mockResolvedValue(null);
    const props = await viewProps();
    expect(props.traceRoutes).toBeNull();
    expect(withTraceRoutes).not.toHaveBeenCalled();
  });
});

describe('SondagePage participants', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps names, photos and comments off the page for a guest, but keeps the counts', async () => {
    getSessionUser.mockResolvedValue(null);
    const [response] = (await viewProps()).responses;
    expect(JSON.stringify(response)).not.toMatch(/Laurent|cloudinary|retard|m1/);
    expect(response).toMatchObject({ slots: ['sat-pm'], groupChoice: 'Groupe A' });
  });

  it('sends the full responses to a signed-in member', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    expect((await viewProps()).responses[0]).toMatchObject({ memberName: 'Laurent Vanbelle' });
  });

  it('shows the member\'s current photo, not the copy stored with the vote', async () => {
    getSessionUser.mockResolvedValue({ uid: 'u1' });
    vi.mocked(getMembers).mockResolvedValueOnce([
      { id: 'm1', name: 'Laurent Vanbelle', photoUrl: 'https://res.cloudinary.com/x/new.jpg' },
    ] as Awaited<ReturnType<typeof getMembers>>);
    expect((await viewProps()).responses[0]).toMatchObject({ memberPhotoUrl: 'https://res.cloudinary.com/x/new.jpg' });
  });
});

describe('SondagePage embedded Saturday route vote', () => {
  beforeEach(() => vi.clearAllMocks());

  it('streams the vote: the page does not wait for its Firebase reads', async () => {
    getSessionUser.mockResolvedValue(null);
    const slot = (await viewProps()).saturdayVote;
    expect(loadSaturdayRideVoteData).not.toHaveBeenCalled();
    expect(slot.props.children.props).toMatchObject({ weekendIsoDate: '2026-11-28', spaced: false });
  });

  it('prints the vote when the back office opened one with active rides', async () => {
    loadSaturdayRideVoteData.mockResolvedValueOnce({
      enabled: true,
      activeRides: [{ id: 'r1', date: '2026-11-28', candidateTraceIds: ['t1', 't2'], status: 'Voting' }],
      traces: [],
      votes: [],
      candidateMeta: {},
    });
    const { getByRole, getByText } = render(
      (await SaturdayVoteSlot({ weekendIsoDate: '2026-11-28', events: [], sessionUser: null }))!
    );
    expect(getByRole('region', { name: 'Vote du parcours du samedi' }).className).toContain('sheet-reveal');
    expect(getByText('vote r1')).toBeDefined();
  });

  it('prints nothing when the vote is off or has no ride', async () => {
    loadSaturdayRideVoteData.mockResolvedValueOnce({
      enabled: false,
      activeRides: [] as unknown[],
      traces: [],
      votes: [],
      candidateMeta: {},
    });
    expect(await SaturdayVoteSlot({ events: [], sessionUser: null })).toBeNull();
  });
});
