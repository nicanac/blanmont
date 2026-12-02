import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  updateContactStatusAction,
  updateContactNotesAction,
  deleteContactRequestAction,
} from '@/app/admin/contacts/actions';
import * as contactDb from '@/app/lib/firebase/contact-requests';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import type { SessionUser } from '@/app/lib/auth/session';
import { revalidatePath } from 'next/cache';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

const secretary = {
  id: 'sec-1',
  name: 'Marie Secrétaire',
  email: 'sec@blanmont.be',
  role: ['Secrétaire'],
  isAdmin: false,
  iat: 0,
  exp: 0,
} as SessionUser;

describe('Admin Contacts Server Actions (app/admin/contacts/actions.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue(secretary);
  });

  it('guards every action with the contacts section', async () => {
    vi.spyOn(adminAccessModule, 'requireSectionAccess').mockRejectedValue(
      new Error('Accès refusé. Droits administrateur requis.')
    );
    const updateSpy = vi.spyOn(contactDb, 'updateContactRequest').mockResolvedValue(true);
    const deleteSpy = vi.spyOn(contactDb, 'deleteContactRequest').mockResolvedValue(true);

    const results = await Promise.all([
      updateContactStatusAction('contact_1', 'read'),
      updateContactNotesAction('contact_1', { adminNotes: 'Note' }),
      deleteContactRequestAction('contact_1'),
    ]);

    expect(results.every((r) => r.success === false)).toBe(true);
    expect(adminAccessModule.requireSectionAccess).toHaveBeenCalledWith('contacts');
    expect(updateSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('rejects invalid RTDB record IDs', async () => {
    const updateSpy = vi.spyOn(contactDb, 'updateContactRequest');
    const res = await updateContactStatusAction('bad/id#1', 'read');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/invalide/i);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('updates status to replied with repliedAt and repliedBy and revalidates', async () => {
    const updateSpy = vi.spyOn(contactDb, 'updateContactRequest').mockResolvedValue(true);

    const res = await updateContactStatusAction('contact_123', 'replied');
    expect(res.success).toBe(true);
    expect(res.repliedBy).toBe('Marie Secrétaire');
    expect(res.repliedAt).toBeDefined();
    expect(updateSpy).toHaveBeenCalledWith(
      'contact_123',
      expect.objectContaining({
        status: 'replied',
        repliedBy: 'Marie Secrétaire',
        repliedAt: expect.any(String),
      })
    );
    expect(revalidatePath).toHaveBeenCalledWith('/admin/contacts');
    expect(revalidatePath).toHaveBeenCalledWith('/admin');
  });

  it('updates admin notes after Zod validation', async () => {
    const updateSpy = vi.spyOn(contactDb, 'updateContactRequest').mockResolvedValue(true);
    const res = await updateContactNotesAction('contact_123', {
      adminNotes: '  Réponse envoyée par e-mail  ',
    });

    expect(res.success).toBe(true);
    expect(updateSpy).toHaveBeenCalledWith('contact_123', {
      adminNotes: 'Réponse envoyée par e-mail',
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/contacts');
  });

  it('deletes a contact request and revalidates paths', async () => {
    const deleteSpy = vi.spyOn(contactDb, 'deleteContactRequest').mockResolvedValue(true);
    const res = await deleteContactRequestAction('contact_123');

    expect(res.success).toBe(true);
    expect(deleteSpy).toHaveBeenCalledWith('contact_123');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/contacts');
    expect(revalidatePath).toHaveBeenCalledWith('/admin');
  });
});
