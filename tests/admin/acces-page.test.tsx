/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import AdminAccesPage from '@/app/admin/acces/page';
import { getAdminAccessAction, saveAdminAccessAction } from '@/app/admin/acces/actions';
import { ADMIN_SECTIONS, MATRIX_ROLES } from '@/app/constants/admin-sections';
import type { AdminAccessMatrix } from '@/app/lib/auth/admin-access';

vi.mock('@/app/admin/acces/actions', () => ({
  getAdminAccessAction: vi.fn(),
  saveAdminAccessAction: vi.fn(),
  resetAdminAccessAction: vi.fn(),
}));
vi.mock('@/app/admin/acces/ViewAsPanel', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/acces', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const load = vi.mocked(getAdminAccessAction);
const save = vi.mocked(saveAdminAccessAction);

const matrix: AdminAccessMatrix = {
  roleDefs: MATRIX_ROLES.map(({ key, label }) => ({ key, label, custom: false })),
  roles: { 'Capitaine de Route': ['events'], Trésorier: ['commandes'], Secrétaire: [], Member: [] },
  updatedAt: null,
  updatedBy: null,
};

async function renderPage(): Promise<void> {
  render(<AdminAccesPage />);
  await screen.findByText('Rôles de la matrice');
}

describe('/admin/acces roles editor', () => {
  beforeEach(() => {
    load.mockReset().mockResolvedValue({ success: true, matrix, sections: ADMIN_SECTIONS, builtInRoles: MATRIX_ROLES });
    save.mockReset().mockImplementation(async () => ({ success: true, matrix }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('creates a role, gives it a section and saves it with the matrix', async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText('Nouveau rôle'), { target: { value: 'Traceur' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer le rôle/ }));

    // New column: one checkbox per section (desktop table and phone list both render in jsdom).
    const [traces] = screen.getAllByLabelText('Traceur — Traces & Parcours GPS');
    fireEvent.click(traces);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const input = save.mock.calls[0][0] as {
      roles: Record<string, string[]>;
      customRoles: { key: string; label: string }[];
      hiddenRoles: string[];
    };
    expect(input.customRoles).toEqual([{ key: expect.stringMatching(/^custom-traceur-/), label: 'Traceur' }]);
    expect(input.roles[input.customRoles[0].key]).toEqual(['traces']);
    expect(input.hiddenRoles).toEqual([]);
  });

  it('refuses a name that is already a club role, on submit', async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText('Nouveau rôle'), { target: { value: 'captain' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Créer le rôle/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/déjà un rôle du club/);
    expect(screen.queryAllByLabelText(/^captain — /)).toHaveLength(0);
  });

  it('removes a built-in role, brings it back, and saves a removal as hiddenRoles', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le rôle Capitaine de Route' }));
    expect(screen.queryAllByLabelText('Capitaine de Route — Événements & Sorties')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Rétablir le rôle Capitaine de Route' }));
    expect(screen.getAllByLabelText('Capitaine de Route — Événements & Sorties')[0]).toHaveProperty('checked', true);
    expect((screen.getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Retirer le rôle Secrétaire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const input = save.mock.calls[0][0] as { roles: Record<string, string[]>; hiddenRoles: string[] };
    expect(input.hiddenRoles).toEqual(['Secrétaire']);
    expect(Object.keys(input.roles)).not.toContain('Secrétaire');
  });

  it('renames a created role', async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText('Nouveau rôle'), { target: { value: 'Traceur' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer le rôle/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Renommer le rôle Traceur' }));
    const field = screen.getByLabelText('Nouveau nom du rôle Traceur');
    expect(field.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(/perdent ces accès/)).toBeTruthy();
    fireEvent.change(field, { target: { value: 'Resp. traces' } });
    fireEvent.click(within(field.closest('form') as HTMLElement).getByRole('button', { name: 'Valider' }));
    expect(screen.getAllByLabelText('Resp. traces — Traces & Parcours GPS').length).toBeGreaterThan(0);
  });
});
