import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  getRideReviewSettings: vi.fn(),
  rideReviewRequestsFor: vi.fn(),
  rideFeedbackFor: vi.fn(),
  cookieValue: undefined as string | undefined,
}));
vi.mock('@/app/lib/firebase/ride-review-settings', () => ({ getRideReviewSettings: m.getRideReviewSettings }));
vi.mock('@/app/lib/ride-review-loader', () => ({
  rideReviewRequestsFor: m.rideReviewRequestsFor,
  rideFeedbackFor: m.rideFeedbackFor,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (m.cookieValue ? { value: m.cookieValue } : undefined) }),
}));

import { loadHomeRideReview } from '@/app/lib/home-ride-review';

const ballot = { riders: [{ memberId: 'm-bob', name: 'Bob', group: 'B' }], mine: null };
const ride = (eventId: string, over = {}) => ({
  eventId,
  isoDate: '2026-12-12',
  location: 'Blanmont',
  traces: [],
  kudos: ballot,
  ...over,
});

describe('loadHomeRideReview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.cookieValue = undefined;
    m.getRideReviewSettings.mockResolvedValue({ closeWeekday: 4 });
    m.rideReviewRequestsFor.mockResolvedValue([ride('e-sat')]);
    m.rideFeedbackFor.mockResolvedValue([]);
  });

  it('gives a guest nothing, reading nothing', async () => {
    expect(await loadHomeRideReview(null, [], [], '2026-12-13')).toEqual({ pending: [], feedback: null });
    expect(m.rideReviewRequestsFor).not.toHaveBeenCalled();
  });

  it('returns the vote still to cast, with the closing weekday from the settings', async () => {
    const result = await loadHomeRideReview('m-ana', [], [], '2026-12-13');
    expect(result.pending).toEqual([ride('e-sat')]);
    expect(m.rideReviewRequestsFor).toHaveBeenCalledWith('m-ana', [], [], '2026-12-13', 4);
    expect(m.rideFeedbackFor).toHaveBeenCalledWith([], '2026-12-13', 4);
  });

  it('keeps the vote of a ride whose route review was passed, and ignores the old ride-level cookie', async () => {
    m.cookieValue = 'trace:e-sat:t1';
    m.rideReviewRequestsFor.mockResolvedValue([
      ride('e-sat', { traces: [{ traceId: 't1', name: 'Boucle', existing: null }] }),
    ]);
    const result = await loadHomeRideReview('m-ana', [], [], '2026-12-13');
    expect(result.pending).toEqual([ride('e-sat')]);
  });

  it('hands the « Retours » card the ballot of its ride, voted or passed', async () => {
    const mine = { nomineeId: 'm-bob', reasons: [] };
    m.cookieValue = 'kudos:e-sat';
    m.rideReviewRequestsFor.mockResolvedValue([ride('e-sat', { kudos: { ...ballot, mine } })]);
    m.rideFeedbackFor.mockResolvedValue([{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [] }]);
    const result = await loadHomeRideReview('m-ana', [], [], '2026-12-13');
    expect(result.pending).toEqual([]);
    expect(result.ballot).toEqual({ ...ballot, mine });
  });

  it('gives no ballot when the member did not ride the ride of the « Retours » card', async () => {
    m.rideFeedbackFor.mockResolvedValue([{ eventId: 'e-sun', isoDate: '2026-12-13', location: 'B', traces: [] }]);
    const result = await loadHomeRideReview('m-ana', [], [], '2026-12-14');
    expect(result).not.toHaveProperty('ballot');
  });

  it('drops the questions passed with « Pas cette fois » and those already answered', async () => {
    m.cookieValue = 'kudos:e-old';
    m.rideReviewRequestsFor.mockResolvedValue([
      ride('e-sat', { kudos: { ...ballot, mine: { nomineeId: 'm-bob', reasons: [] } } }),
      ride('e-old'),
    ]);
    m.rideFeedbackFor.mockResolvedValue([{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [] }]);
    const result = await loadHomeRideReview('m-ana', [], [], '2026-12-13');
    expect(result.pending).toEqual([]);
    expect(result.feedback?.eventId).toBe('e-sat');
  });
});
