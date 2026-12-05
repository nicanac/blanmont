// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { reviewMatch } from '@/app/admin/commandes/banque/components/match-review';
import MatchReviewPanel from '@/app/admin/commandes/banque/components/MatchReviewPanel';

const tx = { amountCents: 8300, reference: '100000001246', counterpartyName: 'M. LÉA MARTIN', communication: '' };

describe('reviewMatch', () => {
  it('compares amount in cents, reference and payer name (accents and case ignored)', () => {
    expect(reviewMatch(tx, { memberName: 'Léa Martin', paymentReference: '100000001246', totalPrice: 83 })).toEqual({
      amountDiffCents: 0,
      amountMatches: true,
      referenceMatches: true,
      nameMatches: true,
    });
    const off = reviewMatch(tx, { memberName: 'Ivan Petrov', paymentReference: '100000002247', totalPrice: 75.5 });
    expect(off.amountDiffCents).toBe(750);
    expect(off.referenceMatches).toBe(false);
    expect(off.nameMatches).toBe(false);
  });

  it('has nothing to compare when a side has no reference', () => {
    expect(reviewMatch({ ...tx, reference: undefined }, { memberName: 'Léa', totalPrice: 83 }).referenceMatches).toBeNull();
  });
});

describe('MatchReviewPanel', () => {
  it('puts the transfer and the order side by side with a verdict in words', () => {
    render(<MatchReviewPanel tx={tx} order={{ memberName: 'Léa Martin', totalPrice: 75 }} />);
    expect(screen.getByRole('region', { name: 'Comparaison du virement et de la commande' })).toBeInTheDocument();
    expect(screen.getByText('Virement')).toBeInTheDocument();
    expect(screen.getByText('Commande')).toBeInTheDocument();
    expect(screen.getByText(/Virement supérieur de 8,00/)).toBeInTheDocument();
    expect(screen.getByText('Pas de référence à comparer')).toBeInTheDocument();
    expect(screen.getByText('Nom concordant')).toBeInTheDocument();
  });
});
