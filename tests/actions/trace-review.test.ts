import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSessionUser = vi.fn();
const getTrace = vi.fn();
const getFeedbackForTrace = vi.fn();
const submitFeedback = vi.fn();
const syncTraceRatingStats = vi.fn();
const submitMapPreview = vi.fn();
const revalidatePath = vi.fn();
const revalidateTag = vi.fn();
const requireSectionAccess = vi.fn();
const photoOnce = vi.fn();
const adminRef = vi.fn(() => ({ once: photoOnce }));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: unknown) => fn,
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/app/lib/auth/session', () => ({
  getSessionUser: (...args: unknown[]) => getSessionUser(...args),
  requireAdminSession: vi.fn(),
}));
vi.mock('@/app/lib/auth/admin-access', () => ({
  requireSectionAccess: (...args: unknown[]) => requireSectionAccess(...args),
}));
vi.mock('@/app/lib/firebase/admin', () => ({
  getAdminDatabase: () => ({ ref: adminRef }),
}));
vi.mock('@/app/lib/firebase', () => ({
  getTrace: (...args: unknown[]) => getTrace(...args),
  getFeedbackForTrace: (...args: unknown[]) => getFeedbackForTrace(...args),
  submitFeedback: (...args: unknown[]) => submitFeedback(...args),
  syncTraceRatingStats: (...args: unknown[]) => syncTraceRatingStats(...args),
  submitMapPreview: (...args: unknown[]) => submitMapPreview(...args),
  getKomootImage: vi.fn(),
}));

import { submitTraceReview, uploadMapPreview } from '@/app/actions/traces';

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const member = { id: 'm-julie', name: 'Julie Renard', role: ['Member'], isAdmin: false, email: null, iat: 0, exp: 0 };

describe('submitTraceReview (route sheet reviews)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTrace.mockResolvedValue({ id: 'trace_01', name: 'Boucle' });
    getFeedbackForTrace.mockResolvedValue([]);
    submitFeedback.mockResolvedValue(undefined);
    photoOnce.mockResolvedValue({ val: () => null });
  });

  it('refuses a visitor without writing anything', async () => {
    getSessionUser.mockResolvedValue(null);
    const result = await submitTraceReview(form({ traceId: 'trace_01', rating: '5', comment: 'Top' }));
    expect(result).toEqual({ ok: false, message: 'Connectez-vous pour donner votre avis.' });
    expect(submitFeedback).not.toHaveBeenCalled();
  });

  it('always posts as the session member, ignoring a member or review id sent by the browser', async () => {
    getSessionUser.mockResolvedValue(member);
    getFeedbackForTrace.mockResolvedValue([{ id: 'fb_owner', traceId: 'trace_01', memberId: 'm-nicolas', rating: 5, comment: 'x' }]);

    const result = await submitTraceReview(
      form({ traceId: 'trace_01', rating: '4', comment: ' Belle boucle ', memberId: 'm-nicolas', feedbackId: 'fb_owner' })
    );

    expect(result).toEqual({ ok: true, updated: false });
    expect(submitFeedback).toHaveBeenCalledWith('trace_01', 'm-julie', 4, 'Belle boucle', undefined, {
      memberName: 'Julie Renard',
      memberPhotoUrl: undefined,
    }, {});
    expect(syncTraceRatingStats).toHaveBeenCalledWith('trace_01');
    expect(revalidateTag).toHaveBeenCalledWith('traces', { expire: 0 });
    expect(revalidatePath).toHaveBeenCalledWith('/traces/trace_01');
    expect(revalidatePath).toHaveBeenCalledWith('/traces');
  });

  it("updates the member's own review", async () => {
    getSessionUser.mockResolvedValue(member);
    getFeedbackForTrace.mockResolvedValue([{ id: 'fb_julie', traceId: 'trace_01', memberId: 'm-julie', rating: 3, comment: 'x' }]);
    const result = await submitTraceReview(form({ traceId: 'trace_01', rating: '5', comment: 'Mieux en été' }));
    expect(result).toEqual({ ok: true, updated: true });
    expect(submitFeedback).toHaveBeenCalledWith('trace_01', 'm-julie', 5, 'Mieux en été', 'fb_julie', {
      memberName: 'Julie Renard',
      memberPhotoUrl: undefined,
    }, {});
  });

  it('stores the live member photo from RTDB instead of a stale login cookie photo (#528)', async () => {
    getSessionUser.mockResolvedValue({
      ...member,
      photoUrl: 'https://res.cloudinary.com/club/image/upload/v1/old.jpg',
    });
    const freshPhoto = 'https://res.cloudinary.com/club/image/upload/v2/fresh.jpg';
    photoOnce.mockResolvedValueOnce({ val: () => freshPhoto });

    const result = await submitTraceReview(form({ traceId: 'trace_01', rating: '5', comment: 'Super sortie' }));

    expect(result).toEqual({ ok: true, updated: false });
    expect(adminRef).toHaveBeenCalledWith('members/m-julie/photoUrl');
    expect(submitFeedback).toHaveBeenCalledWith('trace_01', 'm-julie', 5, 'Super sortie', undefined, {
      memberName: 'Julie Renard',
      memberPhotoUrl: freshPhoto,
    }, {});
  });

  it('passes the optional quick answers, keeping only known choices', async () => {
    getSessionUser.mockResolvedValue(member);
    await submitTraceReview(
      form({
        traceId: 'trace_01',
        rating: '4',
        comment: 'Belle boucle',
        q_surface: 'lisse',
        q_traffic: 'inconnu',
        q_effort: 'dur',
      })
    );
    expect(submitFeedback).toHaveBeenCalledWith(
      'trace_01',
      'm-julie',
      4,
      'Belle boucle',
      undefined,
      expect.any(Object),
      { surface: 'lisse', effort: 'dur' }
    );
  });

  it('does not require any quick answer', async () => {
    getSessionUser.mockResolvedValue(member);
    const result = await submitTraceReview(form({ traceId: 'trace_01', rating: '3', comment: 'Ok' }));
    expect(result.ok).toBe(true);
    expect(submitFeedback.mock.calls[0][6]).toEqual({});
  });

  it('checks the rating, the comment and the route', async () => {
    getSessionUser.mockResolvedValue(member);
    expect((await submitTraceReview(form({ traceId: 'trace_01', rating: '0', comment: 'x' }))).ok).toBe(false);
    expect((await submitTraceReview(form({ traceId: 'trace_01', rating: '6', comment: 'x' }))).ok).toBe(false);
    expect((await submitTraceReview(form({ traceId: 'trace_01', rating: '3', comment: '   ' }))).ok).toBe(false);
    expect((await submitTraceReview(form({ traceId: 'trace_01', rating: '3', comment: 'x'.repeat(1001) }))).ok).toBe(false);
    getTrace.mockResolvedValue(null);
    expect(await submitTraceReview(form({ traceId: 'nope', rating: '3', comment: 'x' }))).toEqual({
      ok: false,
      message: 'Ce parcours n’existe plus.',
    });
    expect(submitFeedback).not.toHaveBeenCalled();
  });

  it('reports a failed write in French', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionUser.mockResolvedValue(member);
    submitFeedback.mockRejectedValue(new Error('RTDB down'));
    const result = await submitTraceReview(form({ traceId: 'trace_01', rating: '3', comment: 'x' }));
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/pas pu être enregistré/);
  });

  it('rejects HTML page URLs in uploadMapPreview', async () => {
    requireSectionAccess.mockResolvedValue(undefined);
    await expect(
      uploadMapPreview(
        form({
          traceId: 'trace_01',
          imageUrl: 'https://www.komoot.com/tour/968833009',
        })
      )
    ).rejects.toThrow(/page web/i);
    expect(submitMapPreview).not.toHaveBeenCalled();
  });
});
