import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createContactRequest,
  getContactRequests,
  getContactRequestById,
  updateContactRequest,
  deleteContactRequest,
} from '@/app/lib/firebase/contact-requests';
import * as adminModule from '@/app/lib/firebase/admin';

vi.mock('@/app/lib/firebase/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/firebase/client')>();
  return {
    ...actual,
    isMockMode: false,
    snapshotToArray: vi.fn((snap) => {
      const arr: Array<Record<string, unknown>> = [];
      snap.forEach((child: { key: string; val: () => Record<string, unknown> }) => {
        arr.push({ id: child.key, ...child.val() });
      });
      return arr;
    }),
  };
});

describe('Firebase Contact Requests Service (app/lib/firebase/contact-requests.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a contact request with status new and strips empty phone / undefined values', async () => {
    const setMock = vi.fn().mockResolvedValue(undefined);
    const refMock = vi.fn().mockReturnValue({ set: setMock });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as unknown as ReturnType<typeof adminModule.getAdminDatabase>);

    const created = await createContactRequest({
      fullName: 'Jean Dupont',
      email: 'jean.dupont@example.be',
      phone: '   ',
      topic: 'general',
      subject: 'Question sur les horaires',
      message: 'Bonjour, à quelle heure partez-vous ce samedi ?',
    });

    expect(created.id).toMatch(/^contact_/);
    expect(created.status).toBe('new');
    expect(created.phone).toBeUndefined();
    expect(refMock).toHaveBeenCalledWith(expect.stringContaining('contact-requests/contact_'));
    const writtenPayload = setMock.mock.calls[0][0];
    expect(Object.values(writtenPayload)).not.toContain(undefined);
    expect(writtenPayload).not.toHaveProperty('phone');
  });

  it('fetches all contact requests sorted newest-first', async () => {
    const mockSnapshots = [
      {
        key: 'c-1',
        val: () => ({
          fullName: 'Ancien',
          email: 'a@example.be',
          topic: 'general',
          subject: 'Premier',
          message: 'Premier message envoyé',
          status: 'read',
          createdAt: '2026-11-01T10:00:00.000Z',
        }),
      },
      {
        key: 'c-2',
        val: () => ({
          fullName: 'Récent',
          email: 'b@example.be',
          topic: 'adhesion',
          subject: 'Deuxième',
          message: 'Deuxième message envoyé',
          status: 'new',
          createdAt: '2026-11-15T14:00:00.000Z',
        }),
      },
    ];

    const snapshot = {
      exists: () => true,
      forEach: (cb: (item: unknown) => void) => mockSnapshots.forEach(cb),
    };
    const onceMock = vi.fn().mockResolvedValue(snapshot);
    const refMock = vi.fn().mockReturnValue({ once: onceMock });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as unknown as ReturnType<typeof adminModule.getAdminDatabase>);

    const list = await getContactRequests();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('c-2');
    expect(list[1].id).toBe('c-1');
    expect(refMock).toHaveBeenCalledWith('contact-requests');
  });

  it('fetches a single contact request by id or returns null when missing', async () => {
    const onceMock = vi.fn().mockResolvedValue({
      exists: () => true,
      val: () => ({ fullName: 'Claire', status: 'new' }),
    });
    const refMock = vi.fn().mockReturnValue({ once: onceMock });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as unknown as ReturnType<typeof adminModule.getAdminDatabase>);

    const item = await getContactRequestById('c-99');
    expect(item).toEqual({ id: 'c-99', fullName: 'Claire', status: 'new' });

    onceMock.mockResolvedValueOnce({ exists: () => false });
    expect(await getContactRequestById('missing')).toBeNull();
  });

  it('stamps repliedAt automatically when updating status to replied', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const refMock = vi.fn().mockReturnValue({ update: updateMock });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as unknown as ReturnType<typeof adminModule.getAdminDatabase>);

    const ok = await updateContactRequest('c-1', {
      status: 'replied',
      repliedBy: 'Secrétaire',
    });

    expect(ok).toBe(true);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'replied',
        repliedBy: 'Secrétaire',
        repliedAt: expect.any(String),
        updatedAt: expect.any(String),
      })
    );
  });

  it('deletes a contact request from RTDB', async () => {
    const removeMock = vi.fn().mockResolvedValue(undefined);
    const refMock = vi.fn().mockReturnValue({ remove: removeMock });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as unknown as ReturnType<typeof adminModule.getAdminDatabase>);

    const ok = await deleteContactRequest('c-1');
    expect(ok).toBe(true);
    expect(refMock).toHaveBeenCalledWith('contact-requests/c-1');
    expect(removeMock).toHaveBeenCalledTimes(1);
  });
});
