import { describe, expect, it } from 'vitest';
import {
  RIDE_REVIEW_SKIP_COOKIE,
  buildRideReviewShareMessage,
  DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY,
  inRideReviewWindow,
  memberRodeRide,
  normalizeCloseWeekday,
  rideReviewCloseDate,
  rideReviewPushTtlSeconds,
  kudosQuestionKey,
  parseSkippedQuestions,
  pendingRideReviews,
  rideDayLabel,
  reviewableRideTraces,
  serializeSkippedQuestions,
  traceQuestionKey,
  withoutSkippedQuestions,
  summarizeRideFeedback,
  type RideReviewRequest,
  type RideReviewTrace,
  riderOfTheDayLead,
} from '@/app/lib/ride-review';

describe('inRideReviewWindow', () => {
  it('is false on the day of the ride and before it', () => {
    expect(inRideReviewWindow('2026-12-05', '2026-12-05')).toBe(false);
    expect(inRideReviewWindow('2026-12-05', '2026-12-04')).toBe(false);
  });

  it('is true from the day after the ride', () => {
    expect(inRideReviewWindow('2026-12-05', '2026-12-06')).toBe(true);
  });

  it('stays open until the next Thursday by default, closed on Friday', () => {
    expect(inRideReviewWindow('2026-12-05', '2026-12-10')).toBe(true);
    expect(inRideReviewWindow('2026-12-05', '2026-12-11')).toBe(false);
  });

  it('follows the closing weekday set in the admin', () => {
    // Saturday ride, closing on Saturday: open a full week.
    expect(inRideReviewWindow('2026-12-05', '2026-12-12', 6)).toBe(true);
    expect(inRideReviewWindow('2026-12-05', '2026-12-13', 6)).toBe(false);
    // Closing on Monday: Sunday and Monday only.
    expect(inRideReviewWindow('2026-12-05', '2026-12-07', 1)).toBe(true);
    expect(inRideReviewWindow('2026-12-05', '2026-12-08', 1)).toBe(false);
  });

  it('crosses month and year boundaries', () => {
    // Wednesday 30 December: asked on Thursday 31, closes on Thursday 7 January.
    expect(inRideReviewWindow('2026-12-30', '2027-01-07')).toBe(true);
    expect(inRideReviewWindow('2026-12-30', '2027-01-08')).toBe(false);
  });

  it('is false for empty dates', () => {
    expect(inRideReviewWindow('', '2026-12-06')).toBe(false);
    expect(inRideReviewWindow('2026-12-05', '')).toBe(false);
  });
});

describe('rideReviewCloseDate', () => {
  it('closes a Saturday ride on the next Thursday by default', () => {
    expect(DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY).toBe(4);
    expect(rideReviewCloseDate('2026-12-05')).toBe('2026-12-10');
  });

  it('never closes the day the push goes out: a Wednesday ride closes a week later', () => {
    expect(rideReviewCloseDate('2026-12-09')).toBe('2026-12-17');
    expect(rideReviewCloseDate('2026-12-10')).toBe('2026-12-17'); // Thursday ride
    expect(rideReviewCloseDate('2026-12-06')).toBe('2026-12-10'); // Sunday ride
  });

  it('falls back to Thursday for an invalid weekday', () => {
    expect(rideReviewCloseDate('2026-12-05', 9)).toBe('2026-12-10');
    expect(normalizeCloseWeekday('4')).toBe(4);
    expect(normalizeCloseWeekday(2.5)).toBe(4);
    expect(normalizeCloseWeekday(0)).toBe(0);
  });
});

describe('rideReviewPushTtlSeconds', () => {
  it('keeps the push until the closing day ends in Brussels (midnight, winter time)', () => {
    // Pushed on Sunday 6 December at 18:00 Brussels; closes on Thursday 10 December at 24:00
    // Brussels = 23:00 UTC.
    const now = new Date('2026-12-06T17:00:00Z');
    const closesAt = Date.parse('2026-12-10T23:00:00Z');
    expect(rideReviewPushTtlSeconds('2026-12-05', now)).toBe((closesAt - now.getTime()) / 1000);
  });

  it('uses summer time in summer', () => {
    const now = new Date('2026-06-07T16:00:00Z');
    const closesAt = Date.parse('2026-06-11T22:00:00Z');
    expect(rideReviewPushTtlSeconds('2026-06-06', now)).toBe((closesAt - now.getTime()) / 1000);
  });

  it('keeps at least an hour when the request is already closed', () => {
    expect(rideReviewPushTtlSeconds('2026-12-05', new Date('2026-12-20T10:00:00Z'))).toBe(3600);
  });
});

describe('memberRodeRide', () => {
  const checkedIn = { members: { 'm-ana': { memberId: 'm-ana' } } };

  it('is false without a member id', () => {
    expect(memberRodeRide('', checkedIn, ['m-ana'])).toBe(false);
  });

  it('is true for a checked-in member, even when the poll prefill ran without them', () => {
    expect(memberRodeRide('m-ana', checkedIn, [])).toBe(true);
    expect(memberRodeRide('m-ana', { ...checkedIn, pollPrefill: { at: '2026-12-05T10:00:00Z' } }, [])).toBe(true);
  });

  it('counts a poll respondent while the captain has not run the poll pre-check', () => {
    expect(memberRodeRide('m-bob', checkedIn, ['m-bob'])).toBe(true);
    expect(memberRodeRide('m-bob', null, ['m-bob'])).toBe(true);
    expect(memberRodeRide('m-bob', undefined, ['m-bob'])).toBe(true);
    expect(memberRodeRide('m-bob', { members: {} }, ['m-bob'])).toBe(true);
  });

  it('treats the check-in list as final once pollPrefill is set', () => {
    const attendance = { members: {}, pollPrefill: { at: '2026-12-05T10:00:00Z' } };
    expect(memberRodeRide('m-bob', attendance, ['m-bob'])).toBe(false);
    expect(memberRodeRide('m-bob', { pollPrefill: { at: 'x' } }, ['m-bob'])).toBe(false);
  });

  it('is false for a member neither checked in nor in the poll', () => {
    expect(memberRodeRide('m-zoe', checkedIn, ['m-bob'])).toBe(false);
    expect(memberRodeRide('m-zoe', null, [])).toBe(false);
  });
});

describe('reviewableRideTraces', () => {
  it('keeps catalog traces only (a hand-typed link has no route sheet)', () => {
    expect(reviewableRideTraces({ gpxUrl: 'https://x/a.gpx', traceId: 't1' })).toEqual([{ traceId: 't1' }]);
    expect(reviewableRideTraces({ gpxUrl: 'https://x/a.gpx' })).toEqual([]);
    expect(reviewableRideTraces({})).toEqual([]);
  });

  it('puts the main trace first, with labels, then the extra traces', () => {
    expect(
      reviewableRideTraces({
        gpxUrl: 'https://x/main.gpx',
        traceId: 't-main',
        traceLabel: 'GR1',
        extraTraces: [
          { gpxUrl: 'https://x/b.gpx', traceId: 't-b', label: 'GR2' },
          { gpxUrl: 'https://x/c.gpx' }, // not in the catalog
        ],
      })
    ).toEqual([
      { traceId: 't-main', label: 'GR1' },
      { traceId: 't-b', label: 'GR2' },
    ]);
  });

  it('lists a trace once, the first label winning', () => {
    expect(
      reviewableRideTraces({
        gpxUrl: 'https://x/main.gpx',
        traceId: 't1',
        traceLabel: 'GR1',
        extraTraces: [{ gpxUrl: 'https://x/other.gpx', traceId: 't1', label: 'GR2' }],
      })
    ).toEqual([{ traceId: 't1', label: 'GR1' }]);
  });

  it('omits the label key when a trace has none', () => {
    const [t] = reviewableRideTraces({ gpxUrl: 'https://x/a.gpx', traceId: 't1' });
    expect('label' in t).toBe(false);
  });
});

describe('skipped questions cookie', () => {
  it('has a v2 name: the old cookie held whole rides and is no longer read', () => {
    expect(RIDE_REVIEW_SKIP_COOKIE).toBe('ride-review-skip-v2');
  });

  it('builds the keys of a vote and of a trace review', () => {
    expect(kudosQuestionKey('e1')).toBe('kudos:e1');
    expect(traceQuestionKey('e1', '-Nt1')).toBe('trace:e1:-Nt1');
  });

  it('parses question keys, trims, dedupes and drops junk (old ride ids included)', () => {
    expect(parseSkippedQuestions('kudos:e1, trace:e1:t_2 ,kudos:e1,,e-old')).toEqual(['kudos:e1', 'trace:e1:t_2']);
    expect(parseSkippedQuestions('kudos:<script>,trace:e1,kudos:a b,kudos:a;b')).toEqual([]);
    expect(parseSkippedQuestions(`kudos:${'x'.repeat(81)}`)).toEqual([]);
    expect(parseSkippedQuestions(`kudos:${'x'.repeat(80)}`)).toEqual([`kudos:${'x'.repeat(80)}`]);
  });

  it('returns [] for empty values', () => {
    expect(parseSkippedQuestions(undefined)).toEqual([]);
    expect(parseSkippedQuestions(null)).toEqual([]);
    expect(parseSkippedQuestions('')).toEqual([]);
  });

  it('caps at 20 keys, keeping the first (newest) ones', () => {
    const keys = Array.from({ length: 25 }, (_, i) => `kudos:e${i}`);
    const parsed = parseSkippedQuestions(keys.join(','));
    expect(parsed).toHaveLength(20);
    expect(parsed[0]).toBe('kudos:e0');
  });

  it('serializes newest first, deduped and capped, and round-trips', () => {
    expect(serializeSkippedQuestions(['kudos:new', 'kudos:old', 'kudos:new'])).toBe('kudos:new,kudos:old');
    expect(serializeSkippedQuestions([])).toBe('');
    expect(parseSkippedQuestions(serializeSkippedQuestions(['kudos:a', 'trace:a:b']))).toEqual(['kudos:a', 'trace:a:b']);
  });

  it('drops only the questions passed, and the rides left with nothing', () => {
    const ballot = { riders: [{ memberId: 'm-bob', name: 'Bob', group: 'B' }], mine: null };
    const t = (traceId: string): RideReviewTrace => ({ traceId, name: traceId, existing: null });
    const rides: RideReviewRequest[] = [
      { eventId: 'e1', isoDate: '2026-12-12', location: 'B', traces: [t('t1')], kudos: ballot },
      { eventId: 'e2', isoDate: '2026-12-09', location: 'B', traces: [t('t2')] },
    ];
    // The route review of e1 passed: its vote still comes.
    expect(withoutSkippedQuestions(rides, ['trace:e1:t1'])).toEqual([
      { eventId: 'e1', isoDate: '2026-12-12', location: 'B', traces: [], kudos: ballot },
      rides[1],
    ]);
    // Every question of e1 passed, plus e2's only one: nothing left.
    expect(withoutSkippedQuestions(rides, ['trace:e1:t1', 'kudos:e1', 'trace:e2:t2'])).toEqual([]);
    expect(withoutSkippedQuestions(rides, [])).toEqual(rides);
  });
});

describe('pendingRideReviews', () => {
  const trace = (traceId: string, reviewed = false): RideReviewTrace => ({
    traceId,
    name: traceId,
    existing: reviewed ? ({ rating: 4 } as RideReviewTrace['existing']) : null,
  });
  const ride = (eventId: string, traces: RideReviewTrace[]): RideReviewRequest => ({
    eventId,
    isoDate: '2026-12-05',
    location: 'Blanmont',
    traces,
  });

  it('drops reviewed traces and the rides left with none', () => {
    const result = pendingRideReviews([
      ride('e1', [trace('t1', true), trace('t2')]),
      ride('e2', [trace('t3', true)]),
      ride('e3', [trace('t4')]),
    ]);
    expect(result.map((r) => r.eventId)).toEqual(['e1', 'e3']);
    expect(result[0].traces.map((t) => t.traceId)).toEqual(['t2']);
  });

  it('does not mutate its input', () => {
    const input = [ride('e1', [trace('t1', true), trace('t2')])];
    pendingRideReviews(input);
    expect(input[0].traces).toHaveLength(2);
  });

  it('returns [] for no requests', () => {
    expect(pendingRideReviews([])).toEqual([]);
  });
});

describe('rideDayLabel', () => {
  it('writes the French weekday, day and month', () => {
    expect(rideDayLabel('2026-12-05')).toBe('samedi 5 décembre');
    expect(rideDayLabel('2026-12-06')).toBe('dimanche 6 décembre');
    expect(rideDayLabel('2027-01-01')).toBe('vendredi 1 janvier');
  });

  it('gives back an invalid date as is', () => {
    expect(rideDayLabel('')).toBe('');
    expect(rideDayLabel('nope')).toBe('nope');
  });
});

describe('buildRideReviewShareMessage', () => {
  it('builds the WhatsApp text for a single trace', () => {
    const msg = buildRideReviewShareMessage({
      isoDate: '2026-12-05',
      location: 'Blanmont',
      traces: [{ traceId: 'abc', name: 'Boucle de la Hesbaye' }],
    });
    expect(msg.split('\n')[0]).toBe('*Sortie du samedi 5 décembre* · Blanmont');
    expect(msg).toContain('Vous avez roulé ? Notez le parcours, en deux minutes :');
    expect(msg).toContain('• Boucle de la Hesbaye\nhttps://blanmont.vercel.app/traces/abc#feedback-form');
    expect(msg).toContain('vos avis aident à choisir les prochains parcours.');
  });

  it('lists one link per trace, with labels, when the ride has several', () => {
    const msg = buildRideReviewShareMessage({
      isoDate: '2026-12-05',
      location: 'Blanmont',
      traces: [
        { traceId: 't1', name: 'Hesbaye', label: 'GR1' },
        { traceId: 't2', name: 'Dyle' },
      ],
    });
    expect(msg).toContain('Notez le parcours que vous avez suivi, en deux minutes :');
    expect(msg).toContain('• GR1 · Hesbaye\nhttps://blanmont.vercel.app/traces/t1#feedback-form');
    expect(msg).toContain('• Dyle\nhttps://blanmont.vercel.app/traces/t2#feedback-form');
  });

  it('leaves the location out when there is none, and honours a custom origin', () => {
    const msg = buildRideReviewShareMessage({
      isoDate: '2026-12-05',
      traces: [{ traceId: 't1', name: 'Hesbaye' }],
      origin: 'http://localhost:3000',
    });
    expect(msg.split('\n')[0]).toBe('*Sortie du samedi 5 décembre*');
    expect(msg).toContain('http://localhost:3000/traces/t1#feedback-form');
  });
});

describe('summarizeRideFeedback', () => {
  const fb = (rating: number, comment: string, createdAt: string, memberName?: string) => ({
    rating,
    comment,
    createdAt,
    ...(memberName ? { memberName } : {}),
  });

  it('is null when nobody answered since the ride', () => {
    expect(summarizeRideFeedback([], '2026-12-05')).toBeNull();
    expect(summarizeRideFeedback([fb(5, 'Vieux', '2026-11-20T10:00:00Z')], '2026-12-05')).toBeNull();
  });

  it('counts reviews from the ride day on, with a one-decimal mean', () => {
    const result = summarizeRideFeedback(
      [
        fb(5, '', '2026-12-05T18:00:00Z'),
        fb(4, '', '2026-12-06T09:00:00Z'),
        fb(4, '', '2026-12-07T09:00:00Z'),
        fb(1, 'Avant la sortie', '2026-11-01T09:00:00Z'),
      ],
      '2026-12-05'
    );
    expect(result?.count).toBe(3);
    expect(result?.average).toBe(4.3);
  });

  it('keeps the newest comments (at most five) with their author, skipping bare ratings', () => {
    const result = summarizeRideFeedback(
      [
        fb(4, 'Premier', '2026-12-06T08:00:00Z', 'Ana'),
        fb(3, '   ', '2026-12-06T09:00:00Z', 'Bob'),
        fb(5, 'Dernier', '2026-12-07T08:00:00Z', 'Cléo'),
        fb(2, 'Deuxième', '2026-12-06T12:00:00Z'),
      ],
      '2026-12-05'
    );
    expect(result?.comments).toEqual([
      { rating: 5, text: 'Dernier', author: 'Cléo' },
      { rating: 2, text: 'Deuxième' },
      { rating: 4, text: 'Premier', author: 'Ana' },
    ]);
  });

  it('caps the comments at five', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      fb(4, `Avis ${i}`, `2026-12-06T0${i}:00:00Z`)
    );
    expect(summarizeRideFeedback(many, '2026-12-05')?.comments).toHaveLength(5);
  });

  it('counts a review edited after the ride', () => {
    const edited = { ...fb(5, 'Revu', '2026-10-01T09:00:00Z'), updatedAt: '2026-12-06T09:00:00Z' };
    expect(summarizeRideFeedback([edited], '2026-12-05')?.count).toBe(1);
  });
});

describe('riderOfTheDayLead', () => {
  const result = {
    voters: 2,
    winners: [{ memberId: 'm-seb', name: 'Sébastien', votes: 2, reasons: [], notes: [] }],
  };
  const feedback = { eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [], riderOfTheDay: result };
  const trace = { traceId: 't1', name: 'GR 53', existing: null };

  it('leads the trace questions once the member voted', () => {
    const pending = [{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [trace] }];
    expect(riderOfTheDayLead(pending, feedback)).toEqual({ eventId: 'e-sat', isoDate: '2026-12-12', result });
  });

  it('stays hidden while the vote of that ride is still asked', () => {
    const ballot = { riders: [{ memberId: 'm-seb', name: 'Sébastien', group: 'A' }], mine: null };
    const pending = [{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [trace], kudos: ballot }];
    expect(riderOfTheDayLead(pending, feedback)).toBeNull();
  });

  it('is null without a vote or without feedback', () => {
    const { riderOfTheDay: _none, ...noVote } = feedback;
    expect(riderOfTheDayLead([], noVote)).toBeNull();
    expect(riderOfTheDayLead([], null)).toBeNull();
  });
});
