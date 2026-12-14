import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getAdminAccessAction,
  getMyAdminAccessAction,
  resetAdminAccessAction,
  saveAdminAccessAction,
} from '@/app/admin/acces/actions';
import { clearAdminAccessCache } from '@/app/lib/auth/admin-access';
import { ADMIN_SECTION_IDS } from '@/app/constants/admin-sections';
import { signSessionToken } from '@/app/lib/auth/session';
import { USERS, fakeDb, type TestUser } from '../lib/rbac-fixtures';

const cookie = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookie.token ? { value: cookie.token } : undefined), set: vi.fn(), delete: vi.fn() }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const loginAs = async (u?: TestUser) => {
  cookie.token = u ? await signSessionToken(u) : undefined;
};
const NODE = 'settings/admin-access';

describe('/admin/acces actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    clearAdminAccessCache();
    cookie.token = undefined;
  });

  it('are admin-only, even for a role that holds every section', async () => {
    const db = fakeDb({ [NODE]: { roles: { Secrétaire: Object.fromEntries(ADMIN_SECTION_IDS.map((id) => [id, true])) } } });
    for (const u of [undefined, USERS.member, USERS.secretaire]) {
      await loginAs(u);
      expect((await getAdminAccessAction()).success).toBe(false);
      expect((await saveAdminAccessAction({ roles: { Secrétaire: ['members'] } })).success).toBe(false);
      expect((await resetAdminAccessAction()).success).toBe(false);
    }
    expect(db.set).not.toHaveBeenCalled();
  });

  it('give the admin the matrix and the registries', async () => {
    fakeDb({});
    await loginAs(USERS.admin);
    const res = await getAdminAccessAction();
    expect(res.success).toBe(true);
    if (!res.success) return;
    expect(res.matrix.roles.Trésorier).toEqual(['affiliations', 'equipements', 'commandes']);
    expect(res.sections.map((s) => s.id)).toEqual(ADMIN_SECTION_IDS);
    expect(res.builtInRoles.map((r) => r.key)).toEqual(['Capitaine de Route', 'Trésorier', 'Secrétaire', 'Member']);
    expect(res.matrix.roleDefs.every((r) => !r.custom)).toBe(true);
  });

  it('save validates and stores; reset stores the suggested defaults', async () => {
    const db = fakeDb({});
    await loginAs(USERS.admin);
    expect(await saveAdminAccessAction({ roles: { Trésorier: ['settings'] } })).toEqual({
      success: false,
      error: expect.stringMatching(/invalide/),
    });
    const saved = await saveAdminAccessAction({ roles: { Trésorier: ['logs'] } });
    expect(saved.success && saved.matrix.roles.Trésorier).toEqual(['logs']);
    const reset = await resetAdminAccessAction();
    // Suggested defaults, in registry order.
    expect(reset.success && reset.matrix.roles).toEqual({
      'Capitaine de Route': ['sondages', 'events', 'pointage-express', 'carre-vert'],
      Trésorier: ['affiliations', 'equipements', 'commandes'],
      Secrétaire: ['blog', 'galerie', 'members', 'prospects', 'affiliations', 'contacts'],
      Member: [],
    });
    expect(reset.success && reset.matrix.updatedBy).toEqual({ id: 'admin-1', name: 'admin-1' });
    expect(db.set).toHaveBeenCalledTimes(2);
  });

  it('reset reads the stored roles, not a cached copy that predates a created role', async () => {
    const nodes: Record<string, unknown> = { [NODE]: { roles: {} } };
    const db = fakeDb(nodes);
    await loginAs(USERS.admin);
    expect((await getAdminAccessAction()).success).toBe(true); // caches the matrix without Traceur
    nodes[NODE] = { roles: {}, customRoles: { 'custom-traceur-1': { label: 'Traceur', order: 0 } } };
    const reset = await resetAdminAccessAction();
    expect(reset.success && reset.matrix.roleDefs.map((r) => r.label)).toContain('Traceur');
    expect(db.set).toHaveBeenCalledWith(
      NODE,
      expect.objectContaining({ customRoles: { 'custom-traceur-1': { label: 'Traceur', order: 0 } } })
    );
  });

  it('reset brings back removed built-in roles and keeps the created ones with their sections', async () => {
    const db = fakeDb({
      [NODE]: {
        roles: { Trésorier: { logs: true }, 'custom-traceur-1': { traces: true } },
        customRoles: { 'custom-traceur-1': { label: 'Traceur', order: 0 } },
        hiddenRoles: { Secrétaire: true },
      },
    });
    await loginAs(USERS.admin);
    const reset = await resetAdminAccessAction();
    expect(reset.success).toBe(true);
    if (!reset.success) return;
    expect(reset.matrix.roleDefs.map((r) => r.key)).toEqual(['Capitaine de Route', 'Trésorier', 'Secrétaire', 'Member', 'custom-traceur-1']);
    expect(reset.matrix.roles.Trésorier).toEqual(['affiliations', 'equipements', 'commandes']);
    expect(reset.matrix.roles['custom-traceur-1']).toEqual(['traces']);
    expect(db.set).toHaveBeenCalledWith(NODE, expect.objectContaining({ hiddenRoles: {} }));
  });

  it('getMyAdminAccessAction reports the current session access', async () => {
    fakeDb({});
    await loginAs();
    expect(await getMyAdminAccessAction()).toEqual({ isAdmin: false, isOwner: false, sections: [] });
    await loginAs(USERS.capitaine);
    expect(await getMyAdminAccessAction()).toEqual({
      isAdmin: false,
      isOwner: false,
      sections: ['sondages', 'events', 'pointage-express', 'carre-vert'],
    });
    await loginAs(USERS.admin);
    expect((await getMyAdminAccessAction()).sections).toEqual(ADMIN_SECTION_IDS);
  });
});
