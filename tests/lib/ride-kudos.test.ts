import { describe, expect, it } from 'vitest';
import {
  RIDE_KUDOS_MAX_NOTES,
  rideKudosBallot,
  rideKudosReasonLabel,
  rideRiders,
  sanitizeKudosReasons,
  tallyRideKudos,
  votesWord,
  withWinnerPhotos,
  type RideKudosVote,
} from '@/app/lib/ride-kudos';
import { pendingRideReviews, type RideReviewRequest } from '@/app/lib/ride-review';
import { SubmitRideKudosSchema } from '@/app/lib/validation';

const vote = (over: Partial<RideKudosVote> & Pick<RideKudosVote, 'voterId' | 'nomineeId'>): RideKudosVote => ({
  nomineeName: over.nomineeId === 'm-bob' ? 'Bob' : 'Ana',
  reasons: [],
  createdAt: '2026-12-06T09:00:00Z',
  ...over,
});

describe('sanitizeKudosReasons', () => {
  it('keeps known ids once, in display order, three at most', () => {
    expect(sanitizeKudosReasons(['ambiance', 'relais', 'relais', 'nope', 3, 'equipier', 'allure'])).toEqual([
      'equipier',
      'relais',
      'allure',
    ]);
  });

  it('is [] for anything but an array', () => {
    expect(sanitizeKudosReasons(undefined)).toEqual([]);
    expect(sanitizeKudosReasons('relais')).toEqual([]);
  });
});

describe('rideKudosReasonLabel', () => {
  it('reads the label, the id for an unknown one', () => {
    expect(rideKudosReasonLabel('entraide')).toBe('A aidé un coureur');
    expect(rideKudosReasonLabel('x')).toBe('x');
  });
});

describe('rideRiders', () => {
  const members = {
    'm-zoe': { memberId: 'm-zoe', name: 'Zoé', group: 'A' },
    'm-ana': { memberId: 'm-ana', name: 'Ana', group: 'B' },
  };
  const respondents = [
    { memberId: 'm-bob', name: 'Bob', group: null },
    { memberId: 'm-ana', name: 'Ana (poll)', group: 'BC' as const },
  ];

  it('completes the check-in list with the poll before the pre-check, sorted by name', () => {
    expect(rideRiders({ members }, respondents)).toEqual([
      { memberId: 'm-ana', name: 'Ana', group: 'B' },
      { memberId: 'm-bob', name: 'Bob', group: '' },
      { memberId: 'm-zoe', name: 'Zoé', group: 'A' },
    ]);
  });

  it('keeps the check-in list alone once the pre-check ran', () => {
    expect(rideRiders({ members, pollPrefill: { at: 'x' } as never }, respondents).map((r) => r.memberId)).toEqual([
      'm-ana',
      'm-zoe',
    ]);
  });

  it('works with no check-in record, and drops nameless entries', () => {
    expect(rideRiders(null, [...respondents, { memberId: 'm-x', name: ' ', group: null }])).toHaveLength(2);
  });
});

describe('rideKudosBallot', () => {
  const riders = [
    { memberId: 'm-ana', name: 'Ana', group: 'A' },
    { memberId: 'm-bob', name: 'Bob', group: 'B' },
  ];

  it('lists the other riders, without a vote yet', () => {
    expect(rideKudosBallot('m-ana', riders, [])).toEqual({ riders: [riders[1]], mine: null });
  });

  it('is null for a member who did not ride, or rode alone', () => {
    expect(rideKudosBallot('m-zoe', riders, [])).toBeNull();
    expect(rideKudosBallot('m-ana', [riders[0]], [])).toBeNull();
    expect(rideKudosBallot('', riders, [])).toBeNull();
  });

  it("carries the member's vote, unless its nominee is no longer a rider", () => {
    const mine = vote({ voterId: 'm-ana', nomineeId: 'm-bob', reasons: ['relais'], note: 'Merci' });
    expect(rideKudosBallot('m-ana', riders, [mine])?.mine).toEqual({
      nomineeId: 'm-bob',
      reasons: ['relais'],
      note: 'Merci',
    });
    const stale = vote({ voterId: 'm-ana', nomineeId: 'm-gone' });
    expect(rideKudosBallot('m-ana', riders, [stale])?.mine).toBeNull();
  });
});

describe('tallyRideKudos', () => {
  it('is null without a valid vote (none, or a vote for oneself)', () => {
    expect(tallyRideKudos([])).toBeNull();
    expect(tallyRideKudos([vote({ voterId: 'm-ana', nomineeId: 'm-ana' })])).toBeNull();
  });

  it('names the most voted rider with their reasons, most given first, and newest notes', () => {
    const result = tallyRideKudos([
      vote({ voterId: 'm1', nomineeId: 'm-bob', reasons: ['relais'], note: 'Old', createdAt: '2026-12-06T08:00:00Z' }),
      vote({
        voterId: 'm2',
        nomineeId: 'm-bob',
        reasons: ['allure', 'relais'],
        note: ' New ',
        createdAt: '2026-12-06T07:00:00Z',
        updatedAt: '2026-12-06T10:00:00Z',
      }),
      vote({ voterId: 'm3', nomineeId: 'm-ana' }),
    ]);
    expect(result).toEqual({
      voters: 3,
      winners: [
        {
          memberId: 'm-bob',
          name: 'Bob',
          votes: 2,
          reasons: [
            { id: 'relais', label: 'A pris les relais', count: 2 },
            { id: 'allure', label: 'A tenu l’allure', count: 1 },
          ],
          notes: ['New', 'Old'],
        },
      ],
    });
  });

  it('shares the title on a tie, by name', () => {
    const result = tallyRideKudos([
      vote({ voterId: 'm1', nomineeId: 'm-bob' }),
      vote({ voterId: 'm2', nomineeId: 'm-ana' }),
    ]);
    expect(result?.winners.map((w) => w.name)).toEqual(['Ana', 'Bob']);
  });

  it(`keeps ${RIDE_KUDOS_MAX_NOTES} notes at most`, () => {
    const votes = Array.from({ length: 5 }, (_, i) =>
      vote({ voterId: `m${i}`, nomineeId: 'm-bob', note: `n${i}`, createdAt: `2026-12-06T0${i}:00:00Z` })
    );
    expect(tallyRideKudos(votes)?.winners[0].notes).toEqual(['n4', 'n3', 'n2']);
  });
});

describe('withWinnerPhotos', () => {
  const votes: RideKudosVote[] = [
    { voterId: 'm1', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: [], createdAt: 't1' },
    { voterId: 'm2', nomineeId: 'm-ana', nomineeName: 'Ana', reasons: [], createdAt: 't2' },
  ];

  it("puts each winner's current photo, by member id or rider id", () => {
    const result = withWinnerPhotos(tallyRideKudos(votes), [
      { id: 'm-bob', photoUrl: ' https://res.cloudinary.com/x/bob.jpg ' },
      { memberId: 'm-ana', photoUrl: 'https://res.cloudinary.com/x/ana.jpg' },
    ]);
    expect(result?.winners.map((w) => [w.name, w.photoUrl])).toEqual([
      ['Ana', 'https://res.cloudinary.com/x/ana.jpg'],
      ['Bob', 'https://res.cloudinary.com/x/bob.jpg'],
    ]);
  });

  it('leaves placeholders, the default avatar and unknown members on the initials', () => {
    const result = withWinnerPhotos(tallyRideKudos(votes), [
      { id: 'm-bob', photoUrl: 'https://placehold.co/400x400' },
      { id: 'm-ana', photoUrl: '/images/default-avatar.svg' },
    ]);
    expect(result?.winners.every((w) => !('photoUrl' in w))).toBe(true);
    expect(withWinnerPhotos(tallyRideKudos(votes), [])).toEqual(tallyRideKudos(votes));
  });

  it('keeps null for a ride without votes', () => {
    expect(withWinnerPhotos(null, [{ id: 'm-bob', photoUrl: 'https://x/y.jpg' }])).toBeNull();
  });
});

describe('votesWord', () => {
  it('agrees with the count', () => {
    expect(votesWord(1)).toBe('1 vote');
    expect(votesWord(3)).toBe('3 votes');
  });
});

describe('pendingRideReviews with the vote', () => {
  const ballot = { riders: [{ memberId: 'm-bob', name: 'Bob', group: 'B' }], mine: null };
  const base: RideReviewRequest = { eventId: 'e1', isoDate: '2026-12-05', location: 'Blanmont', traces: [] };

  it('keeps a ride whose only question left is the vote', () => {
    expect(pendingRideReviews([{ ...base, kudos: ballot }])).toEqual([{ ...base, kudos: ballot }]);
  });

  it('drops the vote once cast, and the ride when nothing is left', () => {
    const voted = { ...ballot, mine: { nomineeId: 'm-bob', reasons: [] } };
    expect(pendingRideReviews([{ ...base, kudos: voted }])).toEqual([]);
    const withTrace = {
      ...base,
      traces: [{ traceId: 't1', name: 'Hesbaye', existing: null }],
      kudos: voted,
    };
    expect(pendingRideReviews([withTrace])).toEqual([{ ...base, traces: withTrace.traces }]);
  });
});

describe('SubmitRideKudosSchema', () => {
  it('accepts a rider alone, reasons defaulting to []', () => {
    const parsed = SubmitRideKudosSchema.parse({ eventId: 'e1', nomineeId: 'm-bob' });
    expect(parsed).toEqual({ eventId: 'e1', nomineeId: 'm-bob', reasons: [] });
  });

  it('refuses unknown reasons, more than three, a long note, no rider', () => {
    expect(SubmitRideKudosSchema.safeParse({ eventId: 'e1', nomineeId: 'm', reasons: ['x'] }).success).toBe(false);
    expect(
      SubmitRideKudosSchema.safeParse({
        eventId: 'e1',
        nomineeId: 'm',
        reasons: ['equipier', 'relais', 'allure', 'entraide'],
      }).success
    ).toBe(false);
    expect(SubmitRideKudosSchema.safeParse({ eventId: 'e1', nomineeId: 'm', note: 'x'.repeat(141) }).success).toBe(
      false
    );
    expect(SubmitRideKudosSchema.safeParse({ eventId: 'e1', nomineeId: ' ' }).success).toBe(false);
  });
});
