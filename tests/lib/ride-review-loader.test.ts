import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getFeedbackForTrace, getMembers, getTrace, pollRespondentsForRide, getRideKudos } = vi.hoisted(() => ({
  getFeedbackForTrace: vi.fn(),
  getMembers: vi.fn(),
  getTrace: vi.fn(),
  pollRespondentsForRide: vi.fn(),
  getRideKudos: vi.fn(),
}));
vi.mock('@/app/lib/firebase/feedback', () => ({ getFeedbackForTrace }));
vi.mock('@/app/lib/firebase/members', () => ({ getMembers }));
vi.mock('@/app/lib/firebase/ride-kudos', () => ({ getRideKudos }));
vi.mock('@/app/lib/firebase/traces', () => ({ getTrace }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide }));

import { rideFeedbackFor, rideReviewRequestsFor, rideReviewTraces } from '@/app/lib/ride-review-loader';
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
    getRideKudos.mockResolvedValue([]);
    getMembers.mockResolvedValue([]);
  });

  it('asks a member the sheet sync ticked under a /leaderboard id, with the vote, after the poll pre-check', async () => {
    getMembers.mockResolvedValue([
      { id: 'm-ana', name: 'Ana Dubois' },
      { id: 'm-bob', name: 'Bob Leroy' },
    ]);
    const attendance = [
      {
        eventId: 'e-sat',
        members: {
          entry_1: { memberId: 'entry_1', name: 'ana dubois', group: 'A', markedAt: 'x' },
          entry_2: { memberId: 'entry_2', name: 'Bob Leroy', group: 'B', markedAt: 'x' },
        },
        pollPrefill: { at: 't', by: 'Capitaine', memberIds: {} },
      },
    ];
    const [req] = await rideReviewRequestsFor('m-ana', [saturday], attendance, TODAY);
    expect(req.eventId).toBe('e-sat');
    expect(req.kudos).toEqual({ riders: [{ memberId: 'm-bob', name: 'Bob Leroy', group: 'B' }], mine: null });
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

  it('only looks at rides in the window', async () => {
    const events = [
      event({ id: 'today', isoDate: TODAY }),
      event({ id: 'future', isoDate: '2026-12-12' }),
      event({ id: 'old', isoDate: '2026-11-28' }),
    ];
    expect(await rideReviewRequestsFor('m-ana', events, [], TODAY)).toEqual([]);
    expect(pollRespondentsForRide).not.toHaveBeenCalled();
  });

  it('asks about a ride without a catalog trace for the vote alone, when others rode it', async () => {
    const noTrace = event({ id: 'no-trace', isoDate: '2026-12-05', traceId: undefined, gpxUrl: undefined });
    pollRespondentsForRide.mockResolvedValue([ana]);
    // Alone on the ride: nobody to name, nothing to ask.
    expect(await rideReviewRequestsFor('m-ana', [noTrace], [], TODAY)).toEqual([]);

    pollRespondentsForRide.mockResolvedValue([ana, { memberId: 'm-bob', name: 'Bob', group: 'B' }]);
    expect(await rideReviewRequestsFor('m-ana', [noTrace], [], TODAY)).toEqual([
      {
        eventId: 'no-trace',
        isoDate: '2026-12-05',
        location: 'Blanmont',
        traces: [],
        kudos: { riders: [{ memberId: 'm-bob', name: 'Bob', group: 'B' }], mine: null },
      },
    ]);
    expect(getRideKudos).toHaveBeenCalledWith('no-trace');
  });

  it("attaches the member's own vote to the ballot", async () => {
    pollRespondentsForRide.mockResolvedValue([ana, { memberId: 'm-bob', name: 'Bob', group: 'B' }]);
    getRideKudos.mockResolvedValue([
      { voterId: 'm-ana', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['relais'], createdAt: 'x' },
      { voterId: 'm-bob', nomineeId: 'm-ana', nomineeName: 'Ana', reasons: [], createdAt: 'x' },
    ]);
    const [req] = await rideReviewRequestsFor('m-ana', [saturday], [], TODAY);
    expect(req.kudos?.mine).toEqual({ nomineeId: 'm-bob', reasons: ['relais'] });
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

describe('rideFeedbackFor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTrace.mockImplementation(async (id: string) => (TRACES[id] ? { id, ...TRACES[id] } : null));
    getRideKudos.mockResolvedValue([]);
    getMembers.mockResolvedValue([]);
  });

  it("shows the rider of the day with the member's current photo, reading the members once", async () => {
    getFeedbackForTrace.mockResolvedValue([]);
    getRideKudos.mockResolvedValue([
      { voterId: 'm1', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: [], createdAt: '2026-12-06T09:00:00Z' },
    ]);
    getMembers.mockResolvedValue([{ id: 'm-bob', name: 'Bob', photoUrl: 'https://res.cloudinary.com/x/bob.jpg' }]);
    const rides = await rideFeedbackFor(
      [
        event({ id: 'e1', isoDate: '2026-12-05', traceId: undefined, gpxUrl: undefined }),
        event({ id: 'e2', isoDate: '2026-12-06', traceId: undefined, gpxUrl: undefined }),
      ],
      '2026-12-07'
    );
    expect(rides.map((r) => r.riderOfTheDay?.winners[0].photoUrl)).toEqual([
      'https://res.cloudinary.com/x/bob.jpg',
      'https://res.cloudinary.com/x/bob.jpg',
    ]);
    expect(getMembers).toHaveBeenCalledTimes(1);
  });

  it('keeps the rider of the day on the initials when the members cannot be read', async () => {
    getFeedbackForTrace.mockResolvedValue([]);
    getRideKudos.mockResolvedValue([
      { voterId: 'm1', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: [], createdAt: '2026-12-06T09:00:00Z' },
    ]);
    getMembers.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const [ride] = await rideFeedbackFor(
      [event({ id: 'e1', isoDate: '2026-12-05', traceId: undefined, gpxUrl: undefined })],
      '2026-12-07'
    );
    expect(ride.riderOfTheDay?.winners[0]).toMatchObject({ name: 'Bob' });
    expect(ride.riderOfTheDay?.winners[0]).not.toHaveProperty('photoUrl');
  });

  it('lists the most reviewed trace first, a tie keeping the ride order', async () => {
    const review = (id: string) => ({ id, memberId: id, rating: 4, comment: '', createdAt: '2026-12-06T09:00:00Z' });
    getFeedbackForTrace.mockImplementation(async (traceId: string) =>
      ({ t1: [review('a')], t2: [review('b'), review('c')], t3: [review('d')] })[traceId] ?? []
    );
    const [ride] = await rideFeedbackFor(
      [
        event({
          id: 'e1',
          isoDate: '2026-12-05',
          traceLabel: 'Gravel',
          extraTraces: [
            { gpxUrl: 'https://x/b.gpx', traceId: 't2', label: 'GR1' },
            { gpxUrl: 'https://x/c.gpx', traceId: 't3', label: 'GR2' },
          ],
        }),
      ],
      '2026-12-07'
    );
    expect(ride.traces.map((t) => [t.label, t.count])).toEqual([
      ['GR1', 2],
      ['Gravel', 1],
      ['GR2', 1],
    ]);
  });

  it('adds the rider of the day, and keeps a ride whose only answers are votes', async () => {
    getFeedbackForTrace.mockResolvedValue([]);
    getRideKudos.mockResolvedValue([
      { voterId: 'm1', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['allure'], note: 'Métronome', createdAt: '2026-12-06T09:00:00Z' },
      { voterId: 'm2', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: ['allure', 'relais'], createdAt: '2026-12-06T10:00:00Z' },
      { voterId: 'm3', nomineeId: 'm-ana', nomineeName: 'Ana', reasons: [], createdAt: '2026-12-06T11:00:00Z' },
    ]);
    const [ride] = await rideFeedbackFor(
      [event({ id: 'e1', isoDate: '2026-12-05', traceId: undefined, gpxUrl: undefined })],
      '2026-12-07'
    );
    expect(ride.traces).toEqual([]);
    expect(ride.riderOfTheDay).toEqual({
      voters: 3,
      winners: [
        {
          memberId: 'm-bob',
          name: 'Bob',
          votes: 2,
          reasons: [
            { id: 'allure', label: 'A tenu l’allure', count: 2 },
            { id: 'relais', label: 'A pris les relais', count: 1 },
          ],
          notes: ['Métronome'],
        },
      ],
    });
  });

  it('summarises the answers to a ride in its window, newest ride first', async () => {
    getFeedbackForTrace.mockImplementation(async (id: string) =>
      id === 't1'
        ? [
            { id: 'f1', memberId: 'm1', rating: 5, comment: 'Superbe', memberName: 'Ana', createdAt: '2026-12-06T09:00:00Z' },
            { id: 'f2', memberId: 'm2', rating: 4, comment: '', createdAt: '2026-12-07T09:00:00Z' },
          ]
        : []
    );
    const result = await rideFeedbackFor(
      [event({ id: 'e1', isoDate: '2026-12-05' }), event({ id: 'e0', isoDate: '2026-11-01' })],
      '2026-12-07'
    );
    expect(result).toEqual([
      {
        eventId: 'e1',
        isoDate: '2026-12-05',
        location: 'Blanmont',
        traces: [
          {
            traceId: 't1',
            name: 'Boucle de la Hesbaye',
            count: 2,
            average: 4.5,
            comments: [{ rating: 5, text: 'Superbe', author: 'Ana' }],
          },
        ],
      },
    ]);
  });

  it('leaves out rides and traces nobody answered, and rides outside the window', async () => {
    getFeedbackForTrace.mockResolvedValue([]);
    expect(await rideFeedbackFor([event({ id: 'e1', isoDate: '2026-12-05' })], '2026-12-07')).toEqual([]);
    getFeedbackForTrace.mockResolvedValue([
      { id: 'f1', memberId: 'm1', rating: 5, comment: '', createdAt: '2026-12-06T09:00:00Z' },
    ]);
    expect(await rideFeedbackFor([event({ id: 'e1', isoDate: '2026-12-05' })], '2026-12-13')).toEqual([]);
  });

  it('follows the closing weekday set by the admins', async () => {
    getFeedbackForTrace.mockResolvedValue([
      { id: 'f1', memberId: 'm1', rating: 5, comment: '', createdAt: '2026-12-06T09:00:00Z' },
    ]);
    const ride = [event({ id: 'e1', isoDate: '2026-12-05' })];
    // Default close is the Thursday after a Saturday ride (2026-12-10): Friday is too late.
    expect(await rideFeedbackFor(ride, '2026-12-11')).toEqual([]);
    // Closing on Saturday (6) keeps the ride in its window until 2026-12-12.
    expect(await rideFeedbackFor(ride, '2026-12-11', 6)).toHaveLength(1);
  });

  it('never throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getTrace.mockRejectedValue(new Error('down'));
    expect(await rideFeedbackFor([event({ id: 'e1', isoDate: '2026-12-05' })], '2026-12-07')).toEqual([]);
    spy.mockRestore();
  });
});
