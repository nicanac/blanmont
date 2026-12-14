import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  convertAffiliationAction,
  deleteAffiliationAction,
  saveAffiliationConfigAction,
  setAffiliationStatusAction,
  updateAffiliationDetailsAction,
} from '@/app/admin/affiliations/actions';
import * as store from '@/app/lib/firebase/affiliation';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import type { SessionUser } from '@/app/lib/auth/session';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const treasurer = { id: 't-1', name: 'Paul Trésorier', email: 't@blanmont.be', role: ['Trésorier'], isAdmin: false, iat: 0, exp: 0 } as SessionUser;

async function seed() {
  return store.createAffiliationRequest(defaultAffiliationConfig(2027), {
    applicant: { firstName: 'Jean', lastName: 'Dupont', email: 'jean@example.be', membershipType: 'member' },
    family: [],
    jerseys: 0,
    answers: {},
    parentalConsent: false,
  });
}

describe('affiliations server actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    store.resetAffiliationMockStore();
    vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue(treasurer);
  });

  it('guards every action with the affiliations section', async () => {
    const guard = vi
      .spyOn(adminAccessModule, 'requireSectionAccess')
      .mockRejectedValue(new Error('Accès refusé. Droits administrateur requis.'));
    const results = await Promise.all([
      saveAffiliationConfigAction(defaultAffiliationConfig()),
      setAffiliationStatusAction('aff_1', 'paid'),
      updateAffiliationDetailsAction('aff_1', { adminNotes: '', confirmedTotal: '' }, 'new'),
      convertAffiliationAction('aff_1', ['p0']),
      deleteAffiliationAction('aff_1'),
    ]);
    expect(results.every((r) => !r.success && r.error.startsWith('Accès refusé'))).toBe(true);
    expect(guard.mock.calls.every(([id]) => id === 'affiliations')).toBe(true);
  });

  it('saves the setup with the editor’s name and reports validation errors in French', async () => {
    const ok = await saveAffiliationConfigAction({ ...defaultAffiliationConfig(), title: 'Bulletin 2027' });
    expect(ok.success && ok.config.updatedBy).toBe('Paul Trésorier');
    const bad = await saveAffiliationConfigAction({ ...defaultAffiliationConfig(), title: '' });
    expect(bad).toEqual({ success: false, error: 'Titre requis' });
  });

  it('confirms a total in euros, which moves a new request to « confirmed »', async () => {
    const req = await seed();
    const res = await updateAffiliationDetailsAction(req.id, { adminNotes: 'Vu', confirmedTotal: '60.5' }, 'new');
    expect(res).toEqual({ success: true, status: 'confirmed' });
    const stored = await store.getAffiliationRequest(req.id);
    expect(stored).toMatchObject({ confirmedTotal: 6050, adminNotes: 'Vu', status: 'confirmed' });
  });

  it('never sets « converted » by hand and validates ids', async () => {
    const req = await seed();
    expect((await setAffiliationStatusAction(req.id, 'converted')).success).toBe(false);
    expect((await setAffiliationStatusAction('../members', 'paid')).success).toBe(false);
    expect((await setAffiliationStatusAction(req.id, 'paid')).success).toBe(true);
    expect((await store.getAffiliationRequest(req.id))?.paidAt).toBeTruthy();
  });

  it('creates members and deletes requests', async () => {
    const req = await seed();
    const res = await convertAffiliationAction(req.id, ['p0']);
    expect(res.success && res.people[0].memberId).toBeTruthy();
    expect((await convertAffiliationAction(req.id, [])).success).toBe(false);
    expect((await deleteAffiliationAction(req.id)).success).toBe(true);
    expect(await store.getAffiliationRequest(req.id)).toBeNull();
  });
});
