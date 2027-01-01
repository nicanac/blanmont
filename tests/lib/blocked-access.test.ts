import { describe, it, expect } from 'vitest';
import { findBlockedMembers } from '@/app/lib/auth/blocked-access';
import type { ActivityLog } from '@/app/types/logging';

const NOW = Date.parse('2026-06-10T12:00:00Z');
const MEMBERS = [
  { id: 'm1', name: 'Ana Test', email: 'Ana@Example.be' },
  { id: 'm2', name: 'Ben Test', email: 'ben@example.be' },
];

const log = (action: string, hoursAgo: number, over: Partial<ActivityLog> = {}): ActivityLog => {
  const timestampMs = NOW - hoursAgo * 3_600_000;
  return {
    id: `log_${timestampMs}`,
    timestamp: new Date(timestampMs).toISOString(),
    timestampMs,
    yearMonth: '2026-06',
    category: 'auth',
    action,
    title: action,
    severity: 'info',
    user: { isAuthenticated: false },
    context: {},
    ...over,
  };
};
const asked = (id: string, h: number) =>
  log('auth:activation_requested', h, { user: { isAuthenticated: false, userId: id }, metadata: { memberKey: id } });
const refused = (email: string, h: number) =>
  log('auth:login_failure', h, { user: { isAuthenticated: false, userEmail: email } });
const loggedIn = (id: string, h: number) =>
  log('auth:login_success', h, { user: { isAuthenticated: true, userId: id } });

describe('findBlockedMembers', () => {
  it('lists who asked for a link and never got in, with their refused sign-ins, last try first', () => {
    const logs = [refused('ana@example.be', 5), asked('m1', 6), asked('m2', 2), asked('m1', 7)];
    expect(findBlockedMembers(logs, MEMBERS, NOW)).toEqual([
      { id: 'm2', name: 'Ben Test', requests: 1, failures: 0, lastTryAt: '2026-06-10T10:00:00.000Z' },
      { id: 'm1', name: 'Ana Test', requests: 2, failures: 1, lastTryAt: '2026-06-10T07:00:00.000Z' },
    ]);
  });

  it('forgets a member who got in, until they are stuck again', () => {
    expect(findBlockedMembers([asked('m1', 6), loggedIn('m1', 5)], MEMBERS, NOW)).toEqual([]);
    expect(findBlockedMembers([asked('m1', 6), loggedIn('m1', 5), asked('m1', 1)], MEMBERS, NOW)).toMatchObject([
      { id: 'm1', requests: 1 },
    ]);
  });

  it('forgets a member the club gave a password to, not the admin who did it', () => {
    const given = log('auth:password_set_by_admin', 3, {
      user: { isAuthenticated: true, userId: 'm2' },
      metadata: { memberKey: 'm1' },
    });
    const blocked = findBlockedMembers([asked('m1', 6), asked('m2', 6), given], MEMBERS, NOW);
    expect(blocked.map((m) => m.id)).toEqual(['m2']);
  });

  it('waits half an hour, and for three refusals when no link was asked for', () => {
    expect(findBlockedMembers([asked('m1', 0.2)], MEMBERS, NOW)).toEqual([]);
    const two = [refused('ben@example.be', 3), refused('ben@example.be', 2)];
    expect(findBlockedMembers(two, MEMBERS, NOW)).toEqual([]);
    expect(findBlockedMembers([...two, refused('BEN@example.be', 1)], MEMBERS, NOW)).toMatchObject([
      { id: 'm2', requests: 0, failures: 3 },
    ]);
  });

  it('leaves out addresses that are not in the directory', () => {
    expect(findBlockedMembers([1, 2, 3].map((h) => refused('x@stranger.example', h)), MEMBERS, NOW)).toEqual([]);
  });
});
