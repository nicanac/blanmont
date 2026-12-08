import { describe, it, expect } from 'vitest';
import {
  brusselsTodayIso,
  deriveRideFromCalendarEvent,
  isSaturdayIso,
  mergeActiveSaturdayRides,
  pickNextSaturdayEventForVote,
} from '@/app/features/saturday-ride/lib/derived-ride';
import type { CalendarEvent, SaturdayRide, Trace } from '@/app/types';

const makeTrace = (id: string, name: string, distance = 85): Trace => ({
  id,
  name,
  distance,
  elevation: 650,
  surface: 'Road',
  quality: 4,
  description: '',
});

const makeEvent = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'ev_1',
  isoDate: '2026-12-12',
  location: 'Blanmont',
  distances: '85',
  departure: '13h00',
  address: 'Place de la Féchère',
  remarks: '',
  alternative: '',
  group: 'Blanmont',
  ...overrides,
});

describe('derived-ride helpers', () => {
  it('checks Saturdays and Brussels date safely across UTC boundaries', () => {
    expect(isSaturdayIso('2026-12-12')).toBe(true);
    expect(isSaturdayIso('2026-12-13')).toBe(false);
    expect(isSaturdayIso('invalid')).toBe(false);
    expect(brusselsTodayIso(new Date('2026-12-11T23:30:00Z'))).toBe('2026-12-12');
  });

  it('derives a vote from 1 linked catalog trace + text alternative', () => {
    const catalog = [makeTrace('trace_01', 'Boucle de Perwez', 88)];
    const event = makeEvent({
      traceId: 'trace_01',
      gpxUrl: 'https://connect.garmin.com/modern/course/1',
      alternative: 'Parcours court 55 km',
    });

    const derived = deriveRideFromCalendarEvent(event, catalog);
    expect(derived).not.toBeNull();
    expect(derived?.ride).toEqual({
      id: 'event_ride_ev_1',
      date: '2026-12-12',
      candidateTraceIds: ['trace_01', 'event_alt_ev_1'],
      status: 'Voting',
    });
    expect(derived?.candidateTraces[1]).toMatchObject({
      id: 'event_alt_ev_1',
      name: 'Parcours court 55 km',
      distance: 55,
      surface: 'Road',
    });
    expect(derived?.candidateMeta.trace_01).toMatchObject({
      origin: 'principal',
      badgeLabel: 'Parcours principal',
    });
    expect(derived?.candidateMeta.event_alt_ev_1).toMatchObject({
      origin: 'alternative',
      badgeLabel: 'Alternative',
      isSynthetic: true,
    });
  });

  it('links alternative to an existing catalog trace when its name matches', () => {
    const catalog = [
      makeTrace('trace_01', 'Grand tour de Hesbaye', 105),
      makeTrace('trace_02', 'Boucle courte de Chastre', 62),
    ];
    const event = makeEvent({
      traceId: 'trace_01',
      gpxUrl: 'https://example.com/1.gpx',
      alternative: 'Boucle courte de Chastre',
    });

    const derived = deriveRideFromCalendarEvent(event, catalog);
    expect(derived?.ride.candidateTraceIds).toEqual(['trace_01', 'trace_02']);
    expect(derived?.candidateMeta.trace_02).toMatchObject({
      origin: 'alternative',
      badgeLabel: 'Alternative',
    });
    expect(derived?.candidateMeta.trace_02.isSynthetic).toBeUndefined();
  });

  it('derives a vote from an unlinked event trace + extraTraces and keeps RTDB-safe IDs', () => {
    const event = makeEvent({
      id: 'ev/with:bad.chars',
      gpxUrl: 'https://connect.garmin.com/modern/course/1',
      traceLabel: 'GR1 · 105 km',
      extraTraces: [
        { label: 'GR2 · 80 km', gpxUrl: 'https://connect.garmin.com/modern/course/2' },
      ],
    });

    const derived = deriveRideFromCalendarEvent(event, []);
    expect(derived?.ride.id).toBe('event_ride_ev_with_bad_chars');
    expect(derived?.ride.candidateTraceIds).toEqual([
      'event_trace_ev_with_bad_chars_0',
      'event_trace_ev_with_bad_chars_1',
    ]);
    expect(derived?.candidateMeta.event_trace_ev_with_bad_chars_0).toMatchObject({
      isSynthetic: true,
      memberOnlyGpxUrl: '/api/trace/ev/with:bad.chars?t=0',
    });
  });

  it('returns null when an event has no trace or only 1 option without alternative', () => {
    expect(deriveRideFromCalendarEvent(makeEvent({ alternative: 'Option sans trace' }), [])).toBeNull();
    expect(
      deriveRideFromCalendarEvent(
        makeEvent({ traceId: 't1', gpxUrl: 'https://example.com/1.gpx', alternative: '' }),
        [makeTrace('t1', 'Solo')]
      )
    ).toBeNull();
  });

  it('picks preferred Saturday date first, otherwise next upcoming Saturday', () => {
    const catalog = [makeTrace('t1', 'Boucle'), makeTrace('t2', 'Alt')];
    const events = [
      makeEvent({ id: 'past', isoDate: '2026-12-05', traceId: 't1', gpxUrl: 'https://x/1', alternative: 'Alt' }),
      makeEvent({ id: 'sun', isoDate: '2026-12-13', traceId: 't1', gpxUrl: 'https://x/1', alternative: 'Alt' }),
      makeEvent({ id: 'next', isoDate: '2026-12-12', traceId: 't1', gpxUrl: 'https://x/1', alternative: 'Alt' }),
      makeEvent({ id: 'later', isoDate: '2026-12-19', traceId: 't1', gpxUrl: 'https://x/1', alternative: 'Alt' }),
    ];

    expect(
      pickNextSaturdayEventForVote(events, catalog, { todayIso: '2026-12-08' })?.eventId
    ).toBe('next');
    expect(
      pickNextSaturdayEventForVote(events, catalog, {
        preferredDate: '2026-12-19',
        todayIso: '2026-12-08',
      })?.eventId
    ).toBe('later');
  });

  it('merges explicit RTDB rides and derived rides while deduplicating same-date votes', () => {
    const catalog = [makeTrace('t1', 'T1'), makeTrace('t2', 'T2'), makeTrace('t3', 'Unused')];
    const derived = deriveRideFromCalendarEvent(
      makeEvent({ id: 'ev1', isoDate: '2026-12-12', traceId: 't1', gpxUrl: 'https://x/1', alternative: 'Alt' }),
      catalog
    );
    const explicitSameDate: SaturdayRide = {
      id: 'ride_explicit',
      date: '2026-12-12',
      candidateTraceIds: ['t1', 't2'],
      status: 'Voting',
    };

    const deduped = mergeActiveSaturdayRides([explicitSameDate], derived, catalog);
    expect(deduped.activeRides.map((r) => r.id)).toEqual(['ride_explicit']);
    expect(deduped.traces.map((t) => t.id)).toEqual(['t1', 't2']);

    const merged = mergeActiveSaturdayRides([], derived, catalog);
    expect(merged.activeRides.map((r) => r.id)).toEqual(['event_ride_ev1']);
    expect(merged.traces.map((t) => t.id)).toEqual(['t1', 'event_alt_ev1']);
  });
});
