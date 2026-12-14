// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import DelegatedDashboard from '@/app/admin/components/DelegatedDashboard';
import {
  buildAffiliationSummary,
  buildInboxSummary,
  buildStockSummary,
  buildTreasurySummary,
} from '@/app/admin/lib/treasury-summary';
import type { AffiliationRequest } from '@/app/types/affiliation';
import type { EquipmentOrder } from '@/app/types/equipment';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// CountUp waits for the viewport; the figure's accessible text is static, so a plain stand-in is enough.
vi.mock('@/app/components/reactbits/CountUp', () => ({
  default: ({ to }: { to: number }) => <span>{to}</span>,
}));

const NOW = new Date('2026-12-07T10:00:00Z');

const order = (over: Partial<EquipmentOrder>): EquipmentOrder => ({
  id: over.id ?? 'o',
  memberName: 'Membre',
  memberEmail: 'm@example.test',
  items: [],
  totalPrice: 0,
  status: 'pending',
  createdAt: '2026-12-01T09:00:00Z',
  ...over,
});

const bulletin = (over: Partial<AffiliationRequest>): AffiliationRequest =>
  ({
    id: over.id ?? 'r',
    season: 2027,
    status: 'new',
    applicant: { firstName: 'Lou', lastName: 'Renard', email: 'l@example.test' },
    family: [],
    jerseys: 0,
    quote: { total: 6000 },
    createdAt: '2026-12-06T09:00:00Z',
    ...over,
  }) as AffiliationRequest;

const treasury = (hasBankAccount = true) =>
  buildTreasurySummary({
    orders: [
      order({ id: 'a', memberName: 'Ana Peeters', totalPrice: 83, createdAt: '2026-11-10T09:00:00Z', paymentReference: '123456789002' }),
      order({ id: 'b', memberName: 'Bo Lemaire', totalPrice: 45.5 }),
      order({ id: 'c', status: 'paid', totalPrice: 60, paidAt: '2026-12-03' }),
    ],
    transactions: [
      {
        id: 't',
        importedAt: '2026-12-04T08:00:00Z',
        valueDate: '2026-12-03',
        amountCents: 2000,
        counterpartyName: 'Jean Dupont',
        counterpartyIbanLast4: '1234',
        communication: '',
        status: 'unmatched',
        reason: 'no-reference',
      },
    ],
    openCampaign: null,
    hasBankAccount,
    deadlineDays: 14,
    todayIso: '2026-12-07',
    now: NOW,
  });

describe('DelegatedDashboard', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    );
  });

  it('gives the treasurer the cash book: amount to collect, unpaid ageing, bank queue and campaign', () => {
    render(
      <DelegatedDashboard
        sections={['statistics', 'contacts', 'equipements', 'commandes']}
        denied={false}
        data={{ treasury: treasury(), stock: null, inbox: null, affiliations: null }}
      />
    );

    const caisse = screen.getByRole('region', { name: 'Caisse des équipements' });
    // 83 + 45,50 still to collect, read as one amount.
    expect(within(caisse).getByText('128,50 €')).toBeInTheDocument();
    expect(within(caisse).getByText('2 commandes en attente de paiement')).toBeInTheDocument();
    expect(within(caisse).getByText(/1 au-delà de 14 j/)).toBeInTheDocument();
    expect(within(caisse).getByRole('img', { name: /Encaissements des 12 derniers mois : décembre 2026 60,00\s€/ })).toBeInTheDocument();
    expect(within(caisse).getByRole('img', { name: /Commandes par statut/ })).toBeInTheDocument();

    const unpaid = screen.getByRole('region', { name: 'Impayés les plus anciens' });
    const rows = within(unpaid).getAllByRole('listitem');
    expect(rows[0].textContent).toContain('Ana Peeters');
    expect(rows[0].textContent).toContain('+++123/4567/89002+++');
    expect(within(rows[0]).getByText('(en retard)')).toBeInTheDocument();

    const bank = screen.getByRole('region', { name: 'Banque · à rapprocher' });
    expect(bank.textContent).toContain('Jean Dupont');
    expect(bank.textContent).toContain('Sans référence');
    expect(within(bank).getByRole('link', { name: 'Rapprocher en banque' })).toHaveAttribute('href', '/admin/commandes/banque');

    expect(screen.getByRole('region', { name: 'Commande groupée' }).textContent).toContain('Aucune campagne ouverte');
    // The header legend carries the treasurer's figures, not a section count.
    expect(screen.queryByText('Sections ouvertes')).toBeNull();
    // The section index still closes the page.
    expect(screen.getByRole('link', { name: 'Commandes Équipement' })).toHaveAttribute('href', '/admin/commandes');
  });

  it('warns when the club has no bank account for the members to pay to', () => {
    render(<DelegatedDashboard sections={['commandes']} denied={false} data={{ treasury: treasury(false), stock: null, inbox: null, affiliations: null }} />);
    expect(screen.getByText(/compte bancaire du club n’est pas configuré/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Configurer les paiements' })).toHaveAttribute('href', '/admin/commandes/paiements');
  });

  it('shows stock and messages panels for the sections that bring them', () => {
    render(
      <DelegatedDashboard
        sections={['equipements', 'contacts']}
        denied={false}
        data={{
          treasury: null,
          stock: buildStockSummary([
            {
              id: 'm',
              name: 'Maillot Aero',
              category: 'Maillot',
              description: '',
              price: 83,
              sizes: ['M'],
              stock: { M: 0 },
              imageUrl: '',
              isAvailable: true,
            },
          ]),
          inbox: buildInboxSummary(
            [
              {
                id: 'q',
                fullName: 'Claire Martin',
                email: 'c@example.test',
                topic: 'general' as never,
                subject: 'Cotisation 2027',
                message: '',
                status: 'new',
                createdAt: '2026-12-06T10:00:00Z',
              },
            ],
            NOW
          ),
          affiliations: null,
        }}
      />
    );
    expect(screen.queryByRole('region', { name: 'Caisse des équipements' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Stock du club' }).textContent).toContain('Épuisé');
    expect(screen.getByRole('region', { name: 'Messages de contact' }).textContent).toContain('Cotisation 2027');
    expect(screen.getByText('Sections ouvertes')).toBeInTheDocument();
  });

  it('lists the affiliation bulletins to handle, oldest first, and counts them in the header', () => {
    render(
      <DelegatedDashboard
        sections={['members', 'affiliations', 'contacts']}
        denied={false}
        data={{
          treasury: null,
          stock: null,
          inbox: null,
          affiliations: buildAffiliationSummary(
            [
              bulletin({ id: 'n' }),
              bulletin({
                id: 'p',
                status: 'paid',
                applicant: { firstName: 'Max', lastName: 'Dubois', email: 'm@example.test' } as never,
                family: [{}, {}] as never,
                confirmedTotal: 15000,
                createdAt: '2026-11-01T09:00:00Z',
                paidAt: '2026-11-20T09:00:00Z',
              }),
              bulletin({ id: 'c', status: 'confirmed' }),
              bulletin({ id: 'x', status: 'converted' }),
            ],
            NOW
          ),
        }}
      />
    );
    const card = screen.getByRole('region', { name: 'Bulletins d’affiliation' });
    expect(card.textContent).toContain('1 total à confirmer · 1 bulletin payé, membres à créer. 1 autre attend le virement.');
    expect(within(card).getByText('2 à traiter')).toBeInTheDocument();
    const rows = within(card).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    // Paid 17 days ago: first and late.
    expect(rows[0].textContent).toContain('Max Dubois');
    expect(rows[0].textContent).toContain('Paiement reçu, membres à créer · 3 personnes');
    expect(rows[0].textContent).toContain('150,00');
    expect(within(rows[0]).getByText('(en retard)')).toBeInTheDocument();
    expect(within(rows[0]).getByRole('link', { name: 'Max Dubois' })).toHaveAttribute('href', '/admin/affiliations/p');
    expect(rows[1].textContent).toContain('Lou Renard');
    expect(rows[1].textContent).toContain('Bulletin reçu, total à confirmer · 1 personne');
    expect(within(rows[1]).queryByText('(en retard)')).toBeNull();
    expect(within(card).getByRole('link', { name: 'Traiter les affiliations' })).toHaveAttribute('href', '/admin/affiliations');
    // Header: the section count, then the affiliations to handle.
    expect(screen.getByText('Sections ouvertes')).toBeInTheDocument();
    expect(screen.getByText('Bulletins à traiter')).toBeInTheDocument();
  });

  it('says there is nothing to handle when no bulletin waits on the club', () => {
    render(
      <DelegatedDashboard
        sections={['affiliations']}
        denied={false}
        data={{
          treasury: null,
          stock: null,
          inbox: null,
          affiliations: buildAffiliationSummary([bulletin({ status: 'converted' })], NOW),
        }}
      />
    );
    const card = screen.getByRole('region', { name: 'Bulletins d’affiliation' });
    expect(card.textContent).toContain('Rien à traiter.');
    expect(card.textContent).toContain('Aucun bulletin en attente.');
    expect(within(card).queryByText(/à traiter$/)).toBeNull();
  });

  it('keeps the plain section index when no panel could be read', () => {
    render(<DelegatedDashboard sections={['statistics']} denied />);
    expect(screen.getByRole('status').textContent).toContain('pas ouverte à votre rôle');
    expect(screen.getByRole('link', { name: 'Statistiques' })).toHaveAttribute('href', '/admin/statistics');
  });
});
