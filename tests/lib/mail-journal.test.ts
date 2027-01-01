import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mailDailyLimit, readMailHealth, recordMail } from '@/app/lib/mail/journal';
import * as activityLogger from '@/app/lib/logging/activityLogger';
import type { ActivityLog } from '@/app/types/logging';

const NOW = Date.parse('2027-01-02T12:00:00Z');
const MIN = 60_000;

function log(minutesAgo: number, action: string, metadata: Record<string, unknown> = {}, userEmail: string | null = null): ActivityLog {
  const timestampMs = NOW - minutesAgo * MIN;
  return { id: `log_${timestampMs}`, timestamp: new Date(timestampMs).toISOString(), timestampMs, action, metadata, user: { isAuthenticated: false, userEmail } } as unknown as ActivityLog;
}
const password = { kind: 'password', ref: 'Ana@Club.be' };
const ride = { kind: 'ride-end', ref: 'evt' };
const lostRefs = (logs: ActivityLog[]): string[] => readMailHealth(logs, NOW, 100).lost.map((m) => `${m.kind}:${m.ref}`);

describe('readMailHealth', () => {
  it('lists what never left, last one first', () => {
    expect(lostRefs([log(50, 'mail:failed', password), log(20, 'mail:failed', ride)])).toEqual(['ride-end:evt', 'password:Ana@Club.be']);
  });

  it('forgets a failure once the same e-mail leaves, whoever sends it', () => {
    for (const action of ['mail:sent', 'mail:sent_by_backup', 'mail:sent_by_firebase']) {
      expect(lostRefs([log(50, 'mail:failed', ride), log(20, action, ride)])).toEqual([]);
    }
    expect(lostRefs([log(50, 'mail:failed', ride), log(20, 'mail:sent', { ...ride, ref: 'other' })])).toEqual(['ride-end:evt']);
    expect(lostRefs([log(50, 'mail:sent', ride), log(20, 'mail:failed', ride)])).toEqual(['ride-end:evt']);
  });

  it('forgets a lost password link once the member gets in or another one leaves', () => {
    const failed = log(50, 'mail:failed', password);
    expect(lostRefs([failed, log(20, 'auth:login_success', {}, 'ana@club.be')])).toEqual([]);
    expect(lostRefs([failed, log(20, 'auth:activation_requested', {}, 'ana@club.be')])).toEqual([]);
    expect(lostRefs([failed, log(20, 'auth:login_success', {}, 'bob@club.be')])).toHaveLength(1);
    expect(lostRefs([failed, log(20, 'auth:login_success')])).toHaveLength(1);
  });

  it('counts a password link once when every service failed, even before a send was tried', () => {
    const gaveUp = log(49, 'auth:activation_email_failed', {}, 'ana@club.be');
    expect(lostRefs([log(50, 'mail:failed', password), gaveUp])).toEqual(['password:ana@club.be']);
    expect(lostRefs([gaveUp])).toEqual(['password:ana@club.be']);
  });

  it('keeps the addresses that were turned down when the others got it', () => {
    const { lost } = readMailHealth([log(10, 'mail:sent', { ...ride, missed: ['bob@club.be'] })], NOW, 100);
    expect(lost).toEqual([{ kind: 'ride-end', ref: 'evt', at: '2027-01-02T11:50:00.000Z', missed: ['bob@club.be'] }]);
  });

  it('counts the day in UTC, as the services do, and warns from 70% of the limit', () => {
    const today = log(60, 'mail:sent', { ...ride, counted: 69 });
    const yesterday = log(13 * 60, 'mail:sent', { ...ride, counted: 500 });
    expect(readMailHealth([today, yesterday], NOW, 100)).toMatchObject({ today: 69, limit: 100, nearLimit: false });
    expect(readMailHealth([today, log(5, 'mail:sent', { ...password, counted: 1 })], NOW, 100)).toMatchObject({ today: 70, nearLimit: true });
  });

  it('counts what another service sent, and ignores every other line', () => {
    const logs = [log(9, 'mail:sent_by_backup', ride), log(8, 'mail:sent_by_firebase', password), log(7, 'mail:failed', {}), log(6, 'admin:event_end_mail_sent', ride)];
    expect(readMailHealth(logs, NOW, 100)).toMatchObject({ rescued: 2, lost: [] });
  });
});

describe('mailDailyLimit', () => {
  it('is 100 unless MAIL_DAILY_LIMIT says otherwise', () => {
    const env = (value?: string) => ({ MAIL_DAILY_LIMIT: value }) as unknown as NodeJS.ProcessEnv;
    expect(mailDailyLimit(env())).toBe(100);
    expect(mailDailyLimit(env('abc'))).toBe(100);
    expect(mailDailyLimit(env('1600'))).toBe(1600);
  });
});

describe('recordMail', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it('never stops a send: a journal that cannot be written is only logged', async () => {
    vi.spyOn(activityLogger, 'recordActivity').mockRejectedValue(new Error('RTDB down'));
    await expect(recordMail({ kind: 'password', ref: 'ana@club.be', outcome: 'sent', recipients: 1 })).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
