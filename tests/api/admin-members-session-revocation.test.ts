import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE as deleteMember, PUT as updateMember } from '@/app/api/admin/members/[id]/route';
import { POST as resetPassword } from '@/app/api/admin/members/[id]/reset-password/route';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as activityLogger from '@/app/lib/logging/activityLogger';
import { clearSessionEpochCache } from '@/app/lib/auth/session-epoch';
import { fakeAdminAuth, fakeMembersDb } from '../lib/fake-firebase';

/**
 * A session cookie carries the roles it was issued with and lives 14 days, so the three events that
 * change what a member may do end their open sessions (session-epoch.ts): a role change, an admin
 * password reset and a deletion.
 */
const context = { params: Promise.resolve({ id: 'mem-123' }) };
const EPOCH_PATH = 'sessionEpochs/mem-123';

function put(body: unknown): Promise<Response> {
  return updateMember(
    new NextRequest('http://localhost:3000/api/admin/members/mem-123', { method: 'PUT', body: JSON.stringify(body) }),
    context
  );
}

describe('member changes end the member’s open sessions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearSessionEpochCache();
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: true,
      user: { id: 'admin-1', name: 'Seb', isAdmin: true },
    } as never);
    vi.spyOn(activityLogger, 'recordActivity').mockResolvedValue('log_1');
  });

  it('a changed role revokes, and says so', async () => {
    const db = fakeMembersDb({ 'mem-123': { name: 'Anne', role: ['Member', 'Admin'], email: 'a@blanmont.be' } });
    const res = await put({ role: ['Member'] }); // demoted
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, sessionsRevoked: true });
    expect(db.sets).toEqual([[EPOCH_PATH, expect.any(Number)]]);
  });

  it('the same roles in another order, or a save without roles, do not revoke', async () => {
    const db = fakeMembersDb({ 'mem-123': { name: 'Anne', role: ['Member', 'Secrétaire'], email: 'a@blanmont.be' } });
    expect((await put({ role: ['Secrétaire', 'Member'] })).status).toBe(200);
    expect((await put({ phone: '0470 00 00 00' })).status).toBe(200);
    expect(db.sets).toEqual([]);
  });

  it('tells the admin when the revocation write failed instead of hiding it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const db = fakeMembersDb({ 'mem-123': { name: 'Anne', role: ['Member', 'Admin'] } });
    // The member update still succeeds; only the session-epoch write is refused.
    const original = (await import('@/app/lib/firebase/admin')).getAdminDatabase();
    vi.spyOn(await import('@/app/lib/firebase/admin'), 'getRealAdminDatabase').mockReturnValue({
      ref: (path: string) =>
        path.startsWith('sessionEpochs/')
          ? {
              set: async () => {
                throw new Error('permission denied');
              },
            }
          : original.ref(path),
    } as never);
    const res = await put({ role: ['Member'] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, sessionsRevoked: false });
    expect(db.update).toHaveBeenCalled();
  });

  it('a deletion revokes', async () => {
    const remove = vi.fn();
    const db = fakeMembersDb({ 'mem-123': { name: 'Anne', role: ['Member'] } });
    const adminModule = await import('@/app/lib/firebase/admin');
    const base = adminModule.getAdminDatabase();
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
      ref: (path: string) => ({ ...base.ref(path), remove: async () => remove(path) }),
    } as never);

    const res = await deleteMember(
      new NextRequest('http://localhost:3000/api/admin/members/mem-123', { method: 'DELETE' }),
      context
    );
    expect(res.status).toBe(200);
    expect(remove).toHaveBeenCalledWith('members/mem-123');
    expect(await res.json()).toEqual({ success: true, sessionsRevoked: true });
    expect(db.sets).toEqual([[EPOCH_PATH, expect.any(Number)]]);
  });

  it('an admin password reset revokes', async () => {
    fakeAdminAuth([{ uid: 'auth-1', email: 'anne@blanmont.be', emailVerified: true }]);
    const db = fakeMembersDb({ 'mem-123': { name: 'Anne', email: 'anne@blanmont.be', authUid: 'auth-1' } });
    const res = await resetPassword(
      new NextRequest('http://localhost:3000/api/admin/members/mem-123/reset-password', {
        method: 'POST',
        body: JSON.stringify({ password: 'secure-password-123' }),
      }),
      context
    );
    expect(res.status).toBe(200);
    expect((await res.json()).sessionsRevoked).toBe(true);
    expect(db.sets).toEqual([[EPOCH_PATH, expect.any(Number)]]);
  });
});
