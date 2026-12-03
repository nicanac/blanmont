import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminModule from '@/app/lib/firebase/admin';
import { MAX_DEVICES_PER_MEMBER, saveSubscription, subscriptionId } from '@/app/lib/push/store';

const endpoint = (n: number | string) => `https://fcm.googleapis.com/fcm/send/${n}`;
const input = (n: number | string) => ({ endpoint: endpoint(n), keys: { p256dh: 'p', auth: 'a' }, topics: ['trace' as const] });

function fakeDb(existing: Record<string, unknown> | null) {
  const update = vi.fn().mockResolvedValue(undefined);
  const memberRef = { once: vi.fn().mockResolvedValue({ val: () => existing }), child: vi.fn(() => ({ update })) };
  const ref = vi.fn(() => memberRef);
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as never);
  return { ref, update };
}

beforeEach(() => vi.restoreAllMocks());

describe('push subscription store', () => {
  it('derives a stable 32-character id from the endpoint', () => {
    expect(subscriptionId(endpoint(1))).toMatch(/^[0-9a-f]{32}$/);
    expect(subscriptionId(endpoint(1))).toBe(subscriptionId(endpoint(1)));
    expect(subscriptionId(endpoint(1))).not.toBe(subscriptionId(endpoint(2)));
  });

  it('stores a new device under the member with a creation date', async () => {
    const db = fakeDb(null);
    expect(await saveSubscription('m1', input(1))).toEqual({ success: true });
    expect(db.ref).toHaveBeenCalledWith('push-subscriptions/m1');
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ endpoint: endpoint(1), topics: ['trace'], createdAt: expect.any(String) }));
  });

  it('keeps the creation date when the same device changes its topics', async () => {
    const db = fakeDb({ [subscriptionId(endpoint(1))]: {} });
    await saveSubscription('m1', input(1));
    expect(db.update.mock.calls[0][0]).not.toHaveProperty('createdAt');
  });

  it('refuses an eleventh device but lets an existing one update', async () => {
    const full = Object.fromEntries(Array.from({ length: MAX_DEVICES_PER_MEMBER }, (_, i) => [subscriptionId(endpoint(i)), {}]));
    const db = fakeDb(full);
    expect(await saveSubscription('m1', input('new'))).toMatchObject({ success: false });
    expect(db.update).not.toHaveBeenCalled();
    expect(await saveSubscription('m1', input(0))).toEqual({ success: true });
  });
});
