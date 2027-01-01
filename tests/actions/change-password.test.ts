import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changePasswordAction } from '@/app/actions/auth';
import * as firebaseMembers from '@/app/lib/firebase/members';
import * as sessionModule from '@/app/lib/auth/session';
import * as epoch from '@/app/lib/auth/session-epoch';
import * as guard from '@/app/lib/auth/simulation-guard';
import * as activityLogger from '@/app/lib/logging/activityLogger';
import { fakeAdminAuth } from '../lib/fake-firebase';
import * as adminModule from '@/app/lib/firebase/admin';

const session = { id: 'm1', name: 'Zoé Essai', email: 'fiche@exemple.be', role: ['Member'], isAdmin: false, iat: 0, exp: 0 };
const change = (currentPassword = 'ancien-1', newPassword = 'nouveau-1') => changePasswordAction({ currentPassword, newPassword });

let auth: ReturnType<typeof fakeAdminAuth>;
let authenticate: ReturnType<typeof vi.fn>;
let revoke: ReturnType<typeof vi.fn>;
let cookie: ReturnType<typeof vi.fn>;
let record: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.restoreAllMocks();
  auth = fakeAdminAuth([{ uid: 'u1', email: 'compte@exemple.be', emailVerified: true }]);
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
    ref: (path: string) => ({ once: async () => ({ val: () => (path === 'members/m1/authUid' ? 'u1' : null) }) }),
  } as never);
  vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(session as never);
  cookie = vi.spyOn(sessionModule, 'setSessionCookie').mockResolvedValue({} as never) as never;
  revoke = vi.spyOn(epoch, 'revokeMemberSessions').mockResolvedValue() as never;
  record = vi.spyOn(activityLogger, 'recordActivity').mockResolvedValue('log') as never;
  authenticate = vi.spyOn(firebaseMembers, 'authenticateMember').mockResolvedValue({
    ok: true,
    member: { id: 'm1', name: 'Zoé Essai', role: ['Member'], verifiedEmail: 'compte@exemple.be' },
  } as never) as never;
});

describe('changePasswordAction', () => {
  it('checks the current password on the login account, changes it and keeps only this device signed in', async () => {
    expect(await change()).toEqual({ success: true });
    expect(authenticate).toHaveBeenCalledWith('compte@exemple.be', 'ancien-1');
    expect(auth.api.updateUser).toHaveBeenCalledWith('u1', { password: 'nouveau-1' });
    expect(revoke).toHaveBeenCalledWith('m1');
    expect(cookie).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' }), 'compte@exemple.be');
    expect(revoke.mock.invocationCallOrder[0]).toBeLessThan(cookie.mock.invocationCallOrder[0]);
    expect(JSON.stringify(record.mock.calls)).not.toMatch(/ancien-1|nouveau-1/);
  });

  it.each([
    ['invalid_credentials', /mot de passe actuel n’est pas le bon/],
    ['too_many_attempts', /Trop de tentatives/],
    ['unavailable', /n’a pas pu être changé/],
  ])('changes nothing when the check answers %s', async (reason, message) => {
    authenticate.mockResolvedValue({ ok: false, reason });
    const result = await change();
    expect(result).toEqual({ success: false, error: expect.stringMatching(message) });
    expect(auth.api.updateUser).not.toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
  });

  it('never changes the password of another member', async () => {
    authenticate.mockResolvedValue({ ok: true, member: { id: 'm2', name: 'Autre', role: [] } });
    expect((await change()).success).toBe(false);
    expect(auth.api.updateUser).not.toHaveBeenCalled();
  });

  it('refuses a short password, a visitor and a simulation before any check', async () => {
    expect((await change('ancien-1', 'court')).success).toBe(false);
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    expect(await change()).toEqual({ success: false, error: expect.stringContaining('session a expiré') });
    vi.spyOn(guard, 'assertNotSimulating').mockRejectedValue(new guard.SimulationDryRunError());
    expect(await change()).toEqual({ success: false, error: guard.SIMULATION_DRY_RUN_MESSAGE });
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('still says the password is changed when the sessions could not be renewed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    revoke.mockRejectedValue(new Error('database down'));
    expect(await change()).toEqual({ success: true });
  });
});
