import { describe, it, expect } from 'vitest';
import { keptPollAttendance, leaderboardDateOf, sameDates } from '@/app/lib/attendance-sync-keep';

const tick = (memberId: string) => ({ memberId, name: memberId.toUpperCase(), group: 'A', markedAt: '2026-12-05T12:00:00Z' });

describe('what the Google Sheet sync keeps of the poll pre-check', () => {
  const events = [
    { id: 'sat', isoDate: '2026-12-05' },
    { id: 'sun', isoDate: '2026-12-06' },
    { id: 'last-year', isoDate: '2025-12-06' },
  ];
  const attendance = [
    // Saturday: ana and bob pre-checked, bob removed by an admin since; cid ticked by hand.
    {
      eventId: 'sat',
      members: { ana: tick('ana'), cid: tick('cid') },
      pollPrefill: { at: 'x', memberIds: { ana: true as const, bob: true as const } },
    },
    // Sunday: ana pre-checked again.
    { eventId: 'sun', members: { ana: tick('ana') }, pollPrefill: { at: 'x', memberIds: { ana: true as const } } },
    // Another year: not part of this sync.
    { eventId: 'last-year', members: { dan: tick('dan') }, pollPrefill: { at: 'x', memberIds: { dan: true as const } } },
  ];

  it('keeps the pre-checked riders still ticked, per ride, and their days per member', () => {
    const kept = keptPollAttendance(events, attendance, 2026);
    expect(Object.keys(kept.membersByEvent).sort()).toEqual(['sat', 'sun']);
    expect(Object.keys(kept.membersByEvent.sat)).toEqual(['ana']); // not bob (removed), not cid (by hand)
    expect(kept.datesByMember.get('ana')).toEqual(['05/12/2026', '06/12/2026']);
    expect(kept.datesByMember.has('bob')).toBe(false);
    expect(kept.datesByMember.has('dan')).toBe(false);
  });

  it('keeps nothing for a ride without pre-check or without attendance', () => {
    const kept = keptPollAttendance(events, [{ eventId: 'sat', members: { cid: tick('cid') } }], 2026);
    expect(kept.membersByEvent).toEqual({});
    expect(kept.datesByMember.size).toBe(0);
    expect(keptPollAttendance(events, [], 2026).membersByEvent).toEqual({});
  });

  it('formats leaderboard days and compares date lists', () => {
    expect(leaderboardDateOf('2026-12-05')).toBe('05/12/2026');
    expect(leaderboardDateOf('nope')).toBeNull();
    expect(sameDates(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameDates(['a', 'b'], ['a', 'c'])).toBe(false);
    expect(sameDates(['a'], ['a', 'a'])).toBe(false);
  });
});
