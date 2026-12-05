// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PassCard from '@/app/components/app-dashboard/PassCard';

describe('PassCard (« Mon tableau » pass block)', () => {
  it('links to the pass and shows a paid cotisation with its validity', () => {
    render(
      <PassCard
        memberName="Julie Martin"
        cotisationStatus="paid"
        cotisationPaidAt="2026-01-16"
        attendance={{ season: 2026, current: 12, previous: 9 }}
      />
    );
    expect(screen.getByRole('link', { name: /Mon pass/ })).toHaveAttribute('href', '/profile/pass');
    expect(screen.getByText('Cotisation à jour')).toBeInTheDocument();
    expect(screen.getByText('Valide jusqu’au 31 décembre 2026 · payée le 16 janvier 2026')).toBeInTheDocument();
  });

  it('flags a cotisation from an earlier season as expirée and a missing one as en attente', () => {
    const { rerender } = render(
      <PassCard memberName="J" cotisationStatus="paid" cotisationPaidAt="2025-02-01" attendance={{ season: 2026, current: 0, previous: 0 }} />
    );
    expect(screen.getByText('Cotisation expirée')).toBeInTheDocument();
    rerender(<PassCard memberName="J" attendance={{ season: 2026, current: 0, previous: 0 }} />);
    expect(screen.getByText('Cotisation en attente')).toBeInTheDocument();
  });

  it('compares the rides of this season with last season at the same date', () => {
    render(<PassCard memberName="J" cotisationStatus="paid" attendance={{ season: 2026, current: 12, previous: 9 }} />);
    expect(screen.getByText('Ma saison 2026')).toBeInTheDocument();
    expect(screen.getByText('▲ +3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Sorties pointées en 2026' })).toHaveAttribute('aria-valuenow', '12');
    expect(screen.getByRole('progressbar', { name: 'Sorties pointées en 2025 à la même date' })).toHaveAttribute('aria-valuenow', '9');
  });

  it('leaves the season strip out when the member has no ride in either season', () => {
    render(<PassCard memberName="J" attendance={{ season: 2026, current: 0, previous: 0 }} />);
    expect(screen.queryByText('Ma saison 2026')).toBeNull();
  });
});
