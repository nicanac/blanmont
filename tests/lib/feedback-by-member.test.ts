import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/lib/firebase/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/firebase/client')>()),
  isMockMode: false,
}));

import * as adminModule from '@/app/lib/firebase/admin';
import { getFeedbackByMember } from '@/app/lib/firebase/feedback';

const feedback = {
  fb_old: { traceId: 'trace_a', memberId: 'member_julie', rating: 4, comment: 'Belle', createdAt: '2026-05-01T08:00:00Z' },
  fb_new: { traceId: 'trace_b', memberId: 'member_julie', rating: 2, comment: 'Trop de trafic', createdAt: '2026-11-01T08:00:00Z' },
  fb_other: { traceId: 'trace_a', memberId: 'member_paul', rating: 5, comment: 'Top', createdAt: '2026-10-01T08:00:00Z' },
};

const snapshot = (value: Record<string, object> | null) => ({
  exists: () => value != null && Object.keys(value).length > 0,
  val: () => value,
  forEach: (cb: (child: { key: string; val: () => unknown }) => unknown) => {
    Object.entries(value ?? {}).forEach(([key, v]) => cb({ key, val: () => v }));
    return false;
  },
});

const only = (memberId: string) =>
  Object.fromEntries(Object.entries(feedback).filter(([, f]) => f.memberId === memberId));

describe('getFeedbackByMember (« Mes avis » in /messages)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns only the member’s reviews, newest first, through the indexed query', async () => {
    const equalTo = vi.fn((id: string) => ({ once: async () => snapshot(only(id)) }));
    const orderByChild = vi.fn(() => ({ equalTo }));
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: () => ({ orderByChild }) } as never);

    const list = await getFeedbackByMember('member_julie');
    expect(orderByChild).toHaveBeenCalledWith('memberId');
    expect(equalTo).toHaveBeenCalledWith('member_julie');
    expect(list.map((f) => f.id)).toEqual(['fb_new', 'fb_old']);
  });

  it('falls back to a scan when the index is missing', async () => {
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
      ref: () => ({
        orderByChild: () => {
          throw new Error('Index not defined');
        },
        once: async () => snapshot(feedback),
      }),
    } as never);

    const list = await getFeedbackByMember('member_julie');
    expect(list.map((f) => f.id)).toEqual(['fb_new', 'fb_old']);
  });

  it('is empty without a member id', async () => {
    expect(await getFeedbackByMember('')).toEqual([]);
  });
});
