import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { signSessionToken } from '@/app/lib/auth/session-token';
import { VIEW_AS_COOKIE_NAME, VIEW_AS_FLAG_COOKIE_NAME } from '@/app/lib/auth/view-as-token';
import { getSessionUser, getRealSessionUser, requireAdminSession, requireOwnerSession } from '@/app/lib/auth/session';
import { clearAdminAccessCache, requireSectionAccess } from '@/app/lib/auth/admin-access';
import {
  getViewAsCandidatesAction,
  getViewAsStateAction,
  startViewAsAction,
  stopViewAsAction,
} from '@/app/actions/view-as';
import { recordActivity } from '@/app/lib/logging/activityLogger';
import * as adminModule from '@/app/lib/firebase/admin';
import * as membersModule from '@/app/lib/firebase/members';
import { USERS, fakeDb, type TestUser } from '../lib/rbac-fixtures';

const jar = vi.hoisted(() => ({ cookies: new Map<string, string>() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.cookies.has(name) ? { name, value: jar.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.cookies.set(name, value),
    delete: (name: string) => void jar.cookies.delete(name),
  }),
  headers: async () => new Headers(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: vi.fn(async () => 'log') }));
vi.mock('@/app/lib/firebase/members', () => ({
  getMembers: vi.fn(async () => [
    { id: 'admin-1', name: 'Admin Un', role: ['Admin'], email: 'admin@example.test' },
    { id: 'tres-1', name: 'Trésorière Deux', role: ['Trésorier'], email: 'tres@example.test' },
    { id: 'mem-1', name: 'Membre Trois', role: ['Member'], email: 'mem@example.test' },
    { id: 'owner-1', name: 'Propriétaire', role: ['Admin'], email: 'owner@example.test' },
  ]),
}));

const loginAs = async (u: TestUser | null) => {
  jar.cookies.clear();
  if (u) jar.cookies.set('ccb_session', await signSessionToken(u));
};
const cookieHeader = () => [...jar.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
const request = (url: string) => new NextRequest(`http://localhost:3000${url}`, { headers: { cookie: cookieHeader() } });
const passes = (res: Response) => res.status === 200 && res.headers.get('x-middleware-next') === '1';
const location = (res: Response) => {
  const url = new URL(res.headers.get('location')!);
  return url.pathname + url.search;
};

describe('« Voir en tant que… » actions', () => {
  beforeEach(() => {
    vi.mocked(recordActivity).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    clearAdminAccessCache();
    fakeDb({}); // matrix absent: suggested defaults (Trésorier → commandes, equipements)
    vi.stubEnv('OWNER_EMAILS', 'owner@example.test');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('are admin-only: members, officers and visitors cannot start one', async () => {
    for (const u of [null, USERS.member, USERS.tresorier, USERS.secretaire]) {
      await loginAs(u);
      expect(await startViewAsAction({ kind: 'visitor' })).toMatchObject({ success: false });
      expect(await getViewAsCandidatesAction()).toMatchObject({ success: false });
      expect(jar.cookies.has(VIEW_AS_COOKIE_NAME)).toBe(false);
    }
    expect(recordActivity).not.toHaveBeenCalled();
  });

  it('lists every member except oneself and the site owner', async () => {
    await loginAs(USERS.admin);
    const res = await getViewAsCandidatesAction();
    expect(res.success && res.members.map((m) => m.id)).toEqual(['mem-1', 'tres-1']);
  });

  it('refuses the owner account and oneself', async () => {
    await loginAs(USERS.admin);
    expect(await startViewAsAction({ kind: 'member', memberId: 'owner-1' })).toEqual({
      success: false,
      error: expect.stringMatching(/propriétaire/),
    });
    expect(await startViewAsAction({ kind: 'member', memberId: 'admin-1' })).toMatchObject({ success: false });
    expect(await startViewAsAction({ kind: 'member', memberId: 'nope' })).toMatchObject({ success: false });
  });

  it('refuses an owner account identified via authUid even when member.email was edited', async () => {
    await loginAs(USERS.admin);
    vi.mocked(membersModule.getMembers).mockResolvedValueOnce([
      { id: 'admin-1', name: 'Admin Un', role: ['Admin'], email: 'admin@example.test' },
      { id: 'owner-renamed', name: 'Proprio', role: ['Admin'], email: 'alias@example.test', authUid: 'uid-owner' } as any,
    ]);
    vi.spyOn(adminModule, 'getAdminAuth').mockReturnValue({
      getUser: vi.fn(async () => ({ email: 'owner@example.test' })),
    } as never);

    expect(await startViewAsAction({ kind: 'member', memberId: 'owner-renamed' })).toEqual({
      success: false,
      error: expect.stringMatching(/propriétaire/),
    });
  });

  it('fails closed when verifying a linked authUid throws', async () => {
    await loginAs(USERS.admin);
    vi.mocked(membersModule.getMembers).mockResolvedValueOnce([
      { id: 'admin-1', name: 'Admin Un', role: ['Admin'], email: 'admin@example.test' },
      { id: 'member-uid', name: 'Membre', role: ['Member'], email: 'm@example.test', authUid: 'uid-err' } as any,
    ]);
    vi.spyOn(adminModule, 'getAdminAuth').mockReturnValue({
      getUser: vi.fn(async () => {
        throw new Error('auth down');
      }),
    } as never);

    expect(await startViewAsAction({ kind: 'member', memberId: 'member-uid' })).toMatchObject({
      success: false,
    });
  });

  it('admin → Trésorier: the server resolves and enforces the Trésorier’s rights', async () => {
    await loginAs(USERS.admin);
    expect(await startViewAsAction({ kind: 'member', memberId: 'tres-1' })).toEqual({ success: true, redirectTo: '/admin' });
    expect(jar.cookies.has(VIEW_AS_COOKIE_NAME)).toBe(true);
    expect(jar.cookies.get(VIEW_AS_FLAG_COOKIE_NAME)).toBe('1');
    expect(recordActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin:view_as_start', user: expect.objectContaining({ userId: 'admin-1' }) })
    );

    expect(await getSessionUser()).toMatchObject({ id: 'tres-1', simulatedBy: { id: 'admin-1' } });
    expect(await getRealSessionUser()).toMatchObject({ id: 'admin-1' });
    await expect(requireAdminSession()).rejects.toThrow(/Accès refusé/);
    await expect(requireSectionAccess('members')).rejects.toThrow(/Accès refusé/);
    await expect(requireSectionAccess('commandes')).resolves.toMatchObject({ id: 'tres-1' });
    expect(await getViewAsStateAction()).toMatchObject({ kind: 'member', targetName: 'Trésorière Deux', byName: 'admin-1' });

    // proxy.ts: pages and APIs answer as for the Trésorier
    expect(passes(await proxy(request('/admin/commandes/banque')))).toBe(true);
    expect(location(await proxy(request('/admin/acces')))).toBe('/admin?acces=refuse');
    expect((await proxy(request('/api/admin/members'))).status).toBe(403);
  });

  it('admin → visitor: no session anywhere, admin pages send to the login', async () => {
    await loginAs(USERS.admin);
    expect(await startViewAsAction({ kind: 'visitor' })).toEqual({ success: true, redirectTo: '/' });
    expect(await getSessionUser()).toBeNull();
    expect(location(await proxy(request('/admin')))).toBe('/login?redirect=%2Fadmin');
    expect((await proxy(request('/api/admin/members'))).status).toBe(401);
    expect(await getViewAsStateAction()).toMatchObject({ kind: 'visitor', targetName: null });
  });

  it('owner simulating an admin loses Paramètres (owner-only) for the simulation', async () => {
    await loginAs(USERS.owner);
    await expect(requireOwnerSession()).resolves.toMatchObject({ id: 'owner-1' });
    expect(await startViewAsAction({ kind: 'member', memberId: 'admin-1' })).toMatchObject({ success: true });
    await expect(requireAdminSession()).resolves.toMatchObject({ id: 'admin-1' });
    await expect(requireOwnerSession()).rejects.toThrow(/propriétaire/);
    expect((await proxy(request('/api/admin/feedback-token'))).status).toBe(403);
  });

  it('a non-admin carrying a view-as cookie gets nothing from it', async () => {
    await loginAs(USERS.admin);
    await startViewAsAction({ kind: 'member', memberId: 'mem-1' });
    const viewAs = jar.cookies.get(VIEW_AS_COOKIE_NAME)!;
    await loginAs(USERS.tresorier);
    jar.cookies.set(VIEW_AS_COOKIE_NAME, viewAs);
    expect(await getSessionUser()).toMatchObject({ id: 'tres-1' });
    expect(await getViewAsStateAction()).toBeNull();
    // A forged or foreign cookie cannot be used to start one either.
    expect(await startViewAsAction({ kind: 'visitor' })).toMatchObject({ success: false });
  });

  it('stop clears the cookies, logs the end, and gives the admin back', async () => {
    await loginAs(USERS.admin);
    await startViewAsAction({ kind: 'member', memberId: 'mem-1' });
    vi.mocked(recordActivity).mockClear();
    expect(await stopViewAsAction()).toEqual({ success: true, redirectTo: '/admin/acces' });
    expect(jar.cookies.has(VIEW_AS_COOKIE_NAME)).toBe(false);
    expect(jar.cookies.has(VIEW_AS_FLAG_COOKIE_NAME)).toBe(false);
    expect(recordActivity).toHaveBeenCalledWith(expect.objectContaining({ action: 'admin:view_as_stop' }));
    expect(await getSessionUser()).toMatchObject({ id: 'admin-1' });
    // Stopping when nothing runs is harmless and logs nothing.
    vi.mocked(recordActivity).mockClear();
    await stopViewAsAction();
    expect(recordActivity).not.toHaveBeenCalled();
  });
});
