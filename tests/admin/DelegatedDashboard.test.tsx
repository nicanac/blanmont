// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import DelegatedDashboard from '@/app/admin/components/DelegatedDashboard';
import { buildInboxSummary, buildStockSummary, buildTreasurySummary } from '@/app/admin/lib/treasury-summary';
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
        data={{ treasury: treasury(), stock: null, inbox: null }}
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
    render(<DelegatedDashboard sections={['commandes']} denied={false} data={{ treasury: treasury(false), stock: null, inbox: null }} />);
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
        }}
      />
    );
    expect(screen.queryByRole('region', { name: 'Caisse des équipements' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Stock du club' }).textContent).toContain('Épuisé');
    expect(screen.getByRole('region', { name: 'Messages de contact' }).textContent).toContain('Cotisation 2027');
    expect(screen.getByText('Sections ouvertes')).toBeInTheDocument();
  });

  it('keeps the plain section index when no panel could be read', () => {
    render(<DelegatedDashboard sections={['statistics']} denied />);
    expect(screen.getByRole('status').textContent).toContain('pas ouverte à votre rôle');
    expect(screen.getByRole('link', { name: 'Statistiques' })).toHaveAttribute('href', '/admin/statistics');
  });
});
