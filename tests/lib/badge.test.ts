import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminModule from '@/app/lib/firebase/admin';
import { getBadgeStatus, getTagEpoch, markBadgeIssued, revokeBadge } from '@/app/lib/badge';

/** In-memory members node with the few RTDB calls badge.ts makes. */
function fakeDb(members: Record<string, Record<string, unknown>>) {
  const store = structuredClone(members);
  const at = (path: string): { id: string; key: string | null } => {
    const [, id, key] = path.split('/');
    return { id, key: key ?? null };
  };
  const ref = vi.fn((path: string) => {
    const { id, key } = at(path);
    const read = (): unknown => (key ? store[id]?.[key] : store[id]);
    return {
      once: vi.fn(async () => ({ exists: () => read() !== undefined, val: () => read() ?? null })),
      set: vi.fn(async (value: unknown) => void (store[id][key as string] = value)),
      remove: vi.fn(async () => void delete store[id][key as string]),
      transaction: vi.fn(async (fn: (c: unknown) => unknown) => {
        store[id][key as string] = fn(store[id][key as string]);
        return { committed: true, snapshot: { val: () => store[id][key as string] } };
      }),
    };
  });
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as never);
  return { store, ref };
}

beforeEach(() => vi.restoreAllMocks());

describe('badge state', () => {
  it('reads a missing, invalid or valid epoch as 0 or the stored number', async () => {
    fakeDb({ a: {}, b: { tagEpoch: -3 }, c: { tagEpoch: 2.5 }, d: { tagEpoch: 'x' }, e: { tagEpoch: 3 } });
    expect(await Promise.all(['a', 'b', 'c', 'd', 'e'].map(getTagEpoch))).toEqual([0, 0, 0, 0, 3]);
  });

  it('reports the issue date only while it belongs to the current epoch', async () => {
    fakeDb({
      ok: { tagEpoch: 1, badge: { issuedAt: '2026-12-03T10:00:00Z', epoch: 1 } },
      stale: { tagEpoch: 2, badge: { issuedAt: '2026-12-03T10:00:00Z', epoch: 1 } },
    });
    expect(await getBadgeStatus('ok')).toEqual({ epoch: 1, issuedAt: '2026-12-03T10:00:00Z' });
    expect(await getBadgeStatus('stale')).toEqual({ epoch: 2, issuedAt: null });
    expect(await getBadgeStatus('missing')).toBeNull();
  });
});

describe('revokeBadge', () => {
  it('bumps the epoch and forgets the issue date', async () => {
    const db = fakeDb({ m1: { tagEpoch: 1, badge: { issuedAt: 'x', epoch: 1 } } });
    expect(await revokeBadge('m1')).toBe(2);
    expect(db.store.m1.tagEpoch).toBe(2);
    expect(db.store.m1.badge).toBeUndefined();
  });

  it('starts from 0 for a member never revoked', async () => {
    fakeDb({ m1: {} });
    expect(await revokeBadge('m1')).toBe(1);
  });

  it('never creates a record for an unknown member', async () => {
    const db = fakeDb({});
    expect(await revokeBadge('ghost')).toBeNull();
    expect(db.store.ghost).toBeUndefined();
  });
});

describe('markBadgeIssued', () => {
  it('records the issue for the current epoch', async () => {
    const db = fakeDb({ m1: { tagEpoch: 1 } });
    expect(await markBadgeIssued('m1', 1)).toBe(true);
    expect(db.store.m1.badge).toMatchObject({ epoch: 1, issuedAt: expect.any(String) });
  });

  it('refuses a stale epoch (revoked meanwhile) and an unknown member', async () => {
    const db = fakeDb({ m1: { tagEpoch: 2 } });
    expect(await markBadgeIssued('m1', 1)).toBe(false);
    expect(db.store.m1.badge).toBeUndefined();
    expect(await markBadgeIssued('ghost', 0)).toBe(false);
  });
});
