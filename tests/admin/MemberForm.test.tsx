/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => '/admin/members/new',
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import NewMemberPage from '@/app/admin/members/new/page';

describe('member form (#362)', () => {
  it('asks for Nom and Prénom separately', () => {
    render(<NewMemberPage />);
    expect(screen.getByLabelText('Nom *')).toBeRequired();
    expect(screen.getByLabelText('Prénom *')).toBeRequired();
    expect(screen.queryByLabelText(/Nom complet/)).toBeNull();
  });

  it('offers the same photo uploader as the edit form instead of a bare URL field (#287)', () => {
    render(<NewMemberPage />);
    expect(screen.getByLabelText('Téléverser une nouvelle photo de profil')).toHaveAttribute('type', 'file');
    expect(screen.getByLabelText('URL manuelle de la photo du membre')).toBeInTheDocument();
    expect(screen.queryByLabelText('Photo URL')).toBeNull();
  });

  it('uses a year-free cotisation label and the new statuses', () => {
    render(<NewMemberPage />);
    const select = screen.getByLabelText('Statut Cotisation Annuelle') as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => [o.value, o.textContent]);
    expect(options).toEqual([
      ['pending', '⏳ En attente de paiement'],
      ['paid', '✓ À jour (Payée)'],
      ['exempt', 'Non affilié'],
      ['honorary', "Membre d'Honneur"],
    ]);
    expect(screen.queryByText(/2026/)).toBeNull();
  });

  it('puts statut, date, licence and phone on one row of four', () => {
    render(<NewMemberPage />);
    const row = screen.getByLabelText('Statut Cotisation Annuelle').closest('.grid')!;
    expect(row.className).toContain('lg:grid-cols-4');
    expect(row.querySelectorAll(':scope > div')).toHaveLength(4);
    expect(row.contains(screen.getByLabelText('Mobile ou téléphone'))).toBe(true);
  });

  it('sends the parts and the "Prénom Nom" display name', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewMemberPage />);
    fireEvent.change(screen.getByLabelText('Nom *'), { target: { value: 'Szustak' } });
    fireEvent.change(screen.getByLabelText('Prénom *'), { target: { value: 'Lucien' } });
    fireEvent.change(screen.getByLabelText('Mobile ou téléphone'), { target: { value: '0470 12 34 56' } });
    fireEvent.change(screen.getByLabelText('Statut Cotisation Annuelle'), { target: { value: 'honorary' } });
    fireEvent.submit(screen.getByLabelText('Nom *').closest('form')!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      name: 'Lucien Szustak',
      firstName: 'Lucien',
      lastName: 'Szustak',
      phone: '0470 12 34 56',
      cotisation2026Status: 'honorary',
    });
    vi.unstubAllGlobals();
  });
});
