import { describe, it, expect, vi, beforeEach } from 'vitest';
import type React from 'react';

const { getSessionUser, withTraceRoutes, loadSaturdayRideVoteData } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  withTraceRoutes: vi.fn(async (traces: unknown[]) =>
    traces.map((t) => ({ ...(t as object), route: null }))
  ),
  loadSaturdayRideVoteData: vi.fn(async () => ({
    enabled: true,
    activeRides: [],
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
vi.mock('@/app/lib/trace-route', () => ({ withTraceRoutes }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser }));
vi.mock('@/app/lib/saturday-ride-loader', () => ({ loadSaturdayRideVoteData }));
vi.mock('@/app/features/sondage/components/WeekendPollView', () => ({ default: () => null }));

import SondagePage from '@/app/sondage/page';
import { getMembers } from '@/app/lib/firebase';

/** Props the page hands to WeekendPollView. */
async function viewProps(): Promise<{
  traces: unknown[];
  responses: Record<string, unknown>[];
  saturdayVote: unknown;
}> {
  const page = (await SondagePage()) as React.ReactElement<{
    children: React.ReactElement<{
      traces: unknown[];
      responses: Record<string, unknown>[];
      saturdayVote: unknown;
    }>;
  }>;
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

  it('passes saturdayVote when enabled with active rides, and null when disabled', async () => {
    getSessionUser.mockResolvedValue(null);
    loadSaturdayRideVoteData.mockResolvedValueOnce({
      enabled: true,
      activeRides: [{ id: 'r1', date: '2026-11-28', candidateTraceIds: ['t1', 't2'], status: 'Voting' }],
      traces: [],
      votes: [],
      candidateMeta: {},
    });
    expect((await viewProps()).saturdayVote).toMatchObject({ enabled: true });

    loadSaturdayRideVoteData.mockResolvedValueOnce({
      enabled: false,
      activeRides: [],
      traces: [],
      votes: [],
      candidateMeta: {},
    });
    expect((await viewProps()).saturdayVote).toBeNull();
  });
});
