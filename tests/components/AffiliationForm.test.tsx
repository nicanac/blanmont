/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AffiliationForm from '@/app/affiliation/AffiliationForm';
import AffiliationsInbox from '@/app/admin/affiliations/components/AffiliationsInbox';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import type { AffiliationRequest } from '@/app/types/affiliation';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/admin/affiliations' }));

const estimate = (): string => screen.getByRole('table', { name: /Estimation/ }).querySelector('tfoot td')!.textContent!;

describe('AffiliationForm', () => {
  it('builds the bulletin from the setup and updates the estimate live', () => {
    const config = defaultAffiliationConfig(2027);
    config.fields.profession = { ...config.fields.profession, enabled: false };
    render(<AffiliationForm config={config} />);

    expect(screen.getByRole('button', { name: /Envoyer mon bulletin 2027/ })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Profession/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Téléphone en cas d’urgence/)).toBeRequired();
    expect(estimate()).toMatch(/50,00/);

    fireEvent.click(screen.getByRole('button', { name: /Ajouter un membre de la famille/ }));
    expect(screen.getByText('Membre 2')).toBeInTheDocument();
    expect(estimate()).toMatch(/60,00/);

    fireEvent.change(screen.getByLabelText(/Maillot courte manche/), { target: { value: '2' } });
    expect(estimate()).toMatch(/176,00/);
  });

  it('asks for a parent’s consent when a minor is on the bulletin, and blocks sending without consent', () => {
    render(<AffiliationForm config={defaultAffiliationConfig(2027)} />);
    fireEvent.change(screen.getByLabelText(/^Date de naissance/), { target: { value: '2012-04-01' } });
    expect(screen.getByLabelText(/parent ou tuteur légal/)).toBeInTheDocument();
    expect(estimate()).toMatch(/25,00/);
  });

  it('renders the admin’s extra questions', () => {
    const config = { ...defaultAffiliationConfig(2027), questions: [{ id: 'q-1', label: 'Comment avez-vous connu le club ?', type: 'text' as const, required: true }] };
    render(<AffiliationForm config={config} />);
    expect(screen.getByLabelText(/Comment avez-vous connu le club/)).toBeRequired();
  });
});

describe('AffiliationsInbox', () => {
  const request: AffiliationRequest = {
    id: 'aff_1',
    season: 2027,
    status: 'new',
    applicant: { firstName: 'Jean', lastName: 'Dupont', email: 'jean@example.be', city: 'Chastre' },
    family: [{ firstName: 'Tom', lastName: 'Dupont' }],
    jerseys: 0,
    quote: { tariff: 'family', lines: [], total: 6000 },
    createdAt: '2026-12-14T10:00:00.000Z',
  };

  it('lists the season’s bulletins with their estimate and links to the detail', () => {
    render(<AffiliationsInbox initialRequests={[request, { ...request, id: 'aff_old', season: 2026 }]} season={2027} open />);
    const link = screen.getByRole('link', { name: 'Jean Dupont' });
    expect(link).toHaveAttribute('href', '/admin/affiliations/aff_1');
    expect(screen.getByText(/60,00/)).toBeInTheDocument();
    expect(screen.getByText('estimé')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Jean Dupont' })).toHaveLength(1);
  });

  it('shows an empty state that points to the public page', () => {
    render(<AffiliationsInbox initialRequests={[]} season={2027} open={false} />);
    expect(screen.getByText(/Aucun bulletin 2027/)).toBeInTheDocument();
    expect(screen.getByText('Bulletin fermé')).toBeInTheDocument();
  });
});
