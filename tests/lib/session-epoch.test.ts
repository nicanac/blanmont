import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminModule from '@/app/lib/firebase/admin';
import {
  SESSION_EPOCH_CACHE_TTL_MS,
  clearSessionEpochCache,
  getSessionEpoch,
  isSessionRevoked,
  revokeMemberSessions,
  sameRoles,
} from '@/app/lib/auth/session-epoch';

/** RTDB fake for `sessionEpochs/<id>` with counters on reads and writes. */
function fakeEpochDb(initial: Record<string, number> = {}, opts: { failReads?: boolean } = {}) {
  const epochs = { ...initial };
  const reads = vi.fn();
  vi.spyOn(adminModule, 'isAdminConfigured').mockReturnValue(true);
  vi.spyOn(adminModule, 'getRealAdminDatabase').mockReturnValue({
    ref: (path: string) => {
      const id = path.replace('sessionEpochs/', '');
      return {
        once: async () => {
          reads(path);
          if (opts.failReads) throw new Error('RTDB down');
          return { val: () => epochs[id] ?? null };
        },
        set: async (value: number) => {
          epochs[id] = value;
        },
      };
    },
  } as never);
  return { epochs, reads };
}

describe('session epoch (stateless session revocation)', () => {
  beforeEach(() => {
    clearSessionEpochCache();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const NOW = Math.floor(new Date('2026-12-20T12:00:00Z').getTime() / 1000);

  it('accepts every token of a member that was never revoked', async () => {
    fakeEpochDb();
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW - 86_400 })).toBe(false);
  });

  it('refuses a token issued before the epoch, keeps one issued at or after it', async () => {
    const { epochs } = fakeEpochDb();
    await revokeMemberSessions('mem-1');
    expect(epochs['mem-1']).toBe(NOW);

    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW - 1 })).toBe(true);
    // Signing in right after the reset (same second) must work.
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW })).toBe(false);
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW + 60 })).toBe(false);
  });

  it("does not touch another member's sessions", async () => {
    fakeEpochDb({ 'mem-1': NOW });
    expect(await isSessionRevoked({ id: 'mem-2', iat: NOW - 500 })).toBe(false);
  });

  it('reads the database once per member per cache window, and again after it', async () => {
    const { reads } = fakeEpochDb({ 'mem-1': NOW - 100 });
    await getSessionEpoch('mem-1');
    await getSessionEpoch('mem-1');
    expect(reads).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(SESSION_EPOCH_CACHE_TTL_MS + 1);
    await getSessionEpoch('mem-1');
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('applies a revocation on this instance at once, without waiting for the cache to expire', async () => {
    fakeEpochDb();
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW - 10 })).toBe(false); // caches epoch 0
    await revokeMemberSessions('mem-1');
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW - 10 })).toBe(true);
  });

  it('fails open when the database cannot be read: the signature and the expiry decide', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fakeEpochDb({ 'mem-1': NOW }, { failReads: true });
    expect(await isSessionRevoked({ id: 'mem-1', iat: NOW - 10 })).toBe(false);
  });

  it('skips the lookup when no Admin database is configured (local mock mode, tests)', async () => {
    const { reads } = fakeEpochDb({ 'mem-1': NOW });
    vi.spyOn(adminModule, 'isAdminConfigured').mockReturnValue(false);
    expect(await getSessionEpoch('mem-1')).toBe(0);
    expect(reads).not.toHaveBeenCalled();
  });

  it('never builds a database path from an id that is not a plain record id', async () => {
    const { reads } = fakeEpochDb();
    expect(await getSessionEpoch('../members/mem-1')).toBe(0);
    expect(await getSessionEpoch('a/b')).toBe(0);
    expect(reads).not.toHaveBeenCalled();
    await expect(revokeMemberSessions('a/b')).rejects.toThrow(/Invalid member id/);
  });

  it('lets the caller see a failed revocation write instead of hiding it', async () => {
    vi.spyOn(adminModule, 'getRealAdminDatabase').mockReturnValue({
      ref: () => ({
        set: async () => {
          throw new Error('permission denied');
        },
      }),
    } as never);
    await expect(revokeMemberSessions('mem-1')).rejects.toThrow('permission denied');
  });

  describe('sameRoles', () => {
    it('ignores order and shape', () => {
      expect(sameRoles(['Member', 'Secrétaire'], ['Secrétaire', 'Member'])).toBe(true);
      expect(sameRoles('Member', ['Member'])).toBe(true);
      expect(sameRoles(undefined, [])).toBe(true);
    });
    it('sees an added or removed role', () => {
      expect(sameRoles(['Member'], ['Member', 'Admin'])).toBe(false);
      expect(sameRoles(['Admin', 'Member'], ['Member'])).toBe(false);
      expect(sameRoles(undefined, ['Member'])).toBe(false);
    });
  });
});
