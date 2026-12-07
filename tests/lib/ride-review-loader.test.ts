import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getFeedbackForTrace, getTrace, pollRespondentsForRide } = vi.hoisted(() => ({
  getFeedbackForTrace: vi.fn(),
  getTrace: vi.fn(),
  pollRespondentsForRide: vi.fn(),
}));
vi.mock('@/app/lib/firebase/feedback', () => ({ getFeedbackForTrace }));
vi.mock('@/app/lib/firebase/traces', () => ({ getTrace }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide }));

import { rideReviewRequestsFor, rideReviewTraces } from '@/app/lib/ride-review-loader';
import type { CalendarEvent } from '@/app/types';

const event = (over: Partial<CalendarEvent> & { id: string; isoDate: string }): CalendarEvent => ({
  location: 'Blanmont',
  distances: '70-90',
  departure: '13h',
  address: '',
  remarks: '',
  alternative: '',
  group: 'Club',
  gpxUrl: 'https://x/a.gpx',
  traceId: 't1',
  ...over,
});

const TRACES: Record<string, { name: string; distance: number; elevation?: number }> = {
  t1: { name: 'Boucle de la Hesbaye', distance: 96.4, elevation: 1240 },
  t2: { name: 'Vallée de la Dyle', distance: 70 },
  t3: { name: 'Sans chiffres', distance: 0, elevation: 0 },
};

describe('rideReviewTraces', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTrace.mockImplementation(async (id: string) => (TRACES[id] ? { id, ...TRACES[id] } : null));
    getFeedbackForTrace.mockResolvedValue([]);
  });

  it('returns the catalog trace with its figures and no review yet', async () => {
    const result = await rideReviewTraces(event({ id: 'e1', isoDate: '2026-12-05' }), 'm-ana');
    expect(result).toEqual([
      { traceId: 't1', name: 'Boucle de la Hesbaye', distanceKm: 96.4, elevationM: 1240, existing: null },
    ]);
  });

  it("attaches the member's own review, not somebody else's", async () => {
    const mine = { id: 'f1', memberId: 'm-ana', rating: 5, comment: 'Top' };
    getFeedbackForTrace.mockResolvedValue([{ id: 'f2', memberId: 'm-bob', rating: 1, comment: 'bof' }, mine]);
    const [t] = await rideReviewTraces(event({ id: 'e1', isoDate: '2026-12-05' }), 'm-ana');
    expect(t.existing).toBe(mine);
  });

  it('keeps the labels of several traces, in ride order, and skips unknown traces', async () => {
    const result = await rideReviewTraces(
      event({
        id: 'e1',
        isoDate: '2026-12-05',
        traceLabel: 'GR1',
        extraTraces: [
          { gpxUrl: 'https://x/b.gpx', traceId: 't2', label: 'GR2' },
          { gpxUrl: 'https://x/c.gpx', traceId: 'gone', label: 'GR3' },
        ],
      }),
      'm-ana'
    );
    expect(result.map((t) => [t.traceId, t.label])).toEqual([
      ['t1', 'GR1'],
      ['t2', 'GR2'],
    ]);
    expect(getTrace).toHaveBeenCalledWith('gone');
  });

  it('leaves out zero distance and elevation', async () => {
    const [t] = await rideReviewTraces(event({ id: 'e1', isoDate: '2026-12-05', traceId: 't3' }), 'm-ana');
    expect(t).toEqual({ traceId: 't3', name: 'Sans chiffres', existing: null });
    expect('distanceKm' in t).toBe(false);
    expect('elevationM' in t).toBe(false);
  });

  it('reads nothing for a ride without catalog trace', async () => {
    const result = await rideReviewTraces(event({ id: 'e1', isoDate: '2026-12-05', traceId: undefined }), 'm-ana');
    expect(result).toEqual([]);
    expect(getTrace).not.toHaveBeenCalled();
  });
});

describe('rideReviewRequestsFor', () => {
  const TODAY = '2026-12-07';
  const saturday = event({ id: 'e-sat', isoDate: '2026-12-05' });
  const sunday = event({ id: 'e-sun', isoDate: '2026-12-06', traceId: 't2', location: 'Wavre' });
  const ana = { memberId: 'm-ana', name: 'Ana', group: 'GR1' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    getTrace.mockImplementation(async (id: string) => (TRACES[id] ? { id, ...TRACES[id] } : null));
    getFeedbackForTrace.mockResolvedValue([]);
    pollRespondentsForRide.mockResolvedValue([]);
  });

  it('drops a ride once its closing weekday (from the admin) is past', async () => {
    pollRespondentsForRide.mockResolvedValue([ana]);
    // Closing on Monday: on Monday 7 December both rides are still open.
    const monday = await rideReviewRequestsFor('m-ana', [saturday, sunday], [], TODAY, 1);
    expect(monday.map((r) => r.eventId)).toEqual(['e-sun', 'e-sat']);
    // On Tuesday 8 December, Saturday's ride (closed on Monday) is gone, Sunday's stays a week.
    const tuesday = await rideReviewRequestsFor('m-ana', [saturday, sunday], [], '2026-12-08', 1);
    expect(tuesday.map((r) => r.eventId)).toEqual(['e-sun']);
  });

  it('is empty without a member, reading nothing', async () => {
    expect(await rideReviewRequestsFor('', [saturday], [], TODAY)).toEqual([]);
    expect(pollRespondentsForRide).not.toHaveBeenCalled();
  });

  it('only looks at rides in the window with a catalog trace', async () => {
    const events = [
      event({ id: 'today', isoDate: TODAY }),
      event({ id: 'future', isoDate: '2026-12-12' }),
      event({ id: 'old', isoDate: '2026-11-28' }),
      event({ id: 'no-trace', isoDate: '2026-12-05', traceId: undefined }),
    ];
    expect(await rideReviewRequestsFor('m-ana', events, [], TODAY)).toEqual([]);
    expect(pollRespondentsForRide).not.toHaveBeenCalled();
  });

  it('asks a checked-in member about the ride, with its traces', async () => {
    const attendance = [{ eventId: 'e-sat', members: { 'm-ana': { memberId: 'm-ana', name: 'Ana', group: 'GR1' } } }];
    const result = await rideReviewRequestsFor('m-ana', [saturday], attendance as never, TODAY);
    expect(result).toEqual([
      {
        eventId: 'e-sat',
        isoDate: '2026-12-05',
        location: 'Blanmont',
        traces: [{ traceId: 't1', name: 'Boucle de la Hesbaye', distanceKm: 96.4, elevationM: 1240, existing: null }],
      },
    ]);
  });

  it('counts a poll respondent when no pre-check ran, not once pollPrefill is set', async () => {
    pollRespondentsForRide.mockResolvedValue([{ memberId: 'm-bob', name: 'Bob', group: 'GR2' }]);
    expect(await rideReviewRequestsFor('m-bob', [saturday], [], TODAY)).toHaveLength(1);
    expect(pollRespondentsForRide).toHaveBeenCalledWith('2026-12-05');

    const prefilled = [{ eventId: 'e-sat', members: {}, pollPrefill: { at: '2026-12-05T10:00:00Z' } }];
    expect(await rideReviewRequestsFor('m-bob', [saturday], prefilled as never, TODAY)).toEqual([]);
  });

  it('skips rides the member did not ride', async () => {
    pollRespondentsForRide.mockResolvedValue([{ memberId: 'm-bob', name: 'Bob', group: 'GR2' }]);
    expect(await rideReviewRequestsFor('m-zoe', [saturday, sunday], [], TODAY)).toEqual([]);
  });

  it('skips a ride whose catalog traces are all unknown', async () => {
    const ghost = event({ id: 'e-ghost', isoDate: '2026-12-05', traceId: 'gone' });
    pollRespondentsForRide.mockResolvedValue([ana]);
    expect(await rideReviewRequestsFor('m-ana', [ghost], [], TODAY)).toEqual([]);
  });

  it('lists several rides newest first whatever the input order', async () => {
    pollRespondentsForRide.mockResolvedValue([ana]);
    const result = await rideReviewRequestsFor('m-ana', [saturday, sunday], [], TODAY);
    expect(result.map((r) => r.eventId)).toEqual(['e-sun', 'e-sat']);
    expect(result[0].location).toBe('Wavre');
  });

  it('keeps an already reviewed trace with the review attached (the UI filters it)', async () => {
    pollRespondentsForRide.mockResolvedValue([ana]);
    const mine = { id: 'f1', memberId: 'm-ana', rating: 4, comment: 'ok' };
    getFeedbackForTrace.mockResolvedValue([mine]);
    const [req] = await rideReviewRequestsFor('m-ana', [saturday], [], TODAY);
    expect(req.traces[0].existing).toBe(mine);
  });

  it('never throws: a Firebase failure gives []', async () => {
    pollRespondentsForRide.mockRejectedValue(new Error('RTDB down'));
    expect(await rideReviewRequestsFor('m-ana', [saturday], [], TODAY)).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });
});
