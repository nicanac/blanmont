/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }));
vi.mock('@/app/components/equipment/GobikSizeGuide', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>Guide des tailles ouvert</div> : null),
}));

import ProductDetail from '@/app/components/shop/ProductDetail';
import { resetCartStore } from '@/app/lib/shop/useCart';

beforeEach(() => {
  toastSuccess.mockReset();
  window.localStorage.clear();
  resetCartStore();
});

const base = { description: 'd', imageUrl: '', isAvailable: true, sizes: ['S', 'M', 'L'] };
const jersey = { ...base, id: 'j1', name: 'Maillot été', category: 'Maillot', price: 79.5, stock: { S: 0, M: 1, L: 5 } };
const bibs = { ...base, id: 'b1', name: 'Cuissard long', category: 'Cuissard', price: 60, stock: { S: 0, M: 0, L: 0 } };
const vest = { ...base, id: 'v1', name: 'Veste', category: 'Veste', price: 105, stock: { S: 0, M: 0, L: 0 } };
const equipment = [jersey, bibs, vest];
const campaign = { id: 'c1', title: 'Hiver', closesAt: '2026-12-12T19:00:00.000Z', equipmentIds: ['b1'] };

describe('ProductDetail', () => {
  it('renders the article directly in the page (not inside a modal dialog) with clean copy', () => {
    const raw = {
      ...jersey,
      id: 'r1',
      name: 'Maillot HYDER',
      description: 'Maillot manche longue HYDER. Code: MaiManLonHO',
      gobikReference: 'LONG SLEEVE JERSEY HYDER MEN CUSTOM',
      productCode: 'MaiManLonHO',
      cut: 'Slim fit',
    };
    render(<ProductDetail product={raw} equipment={[raw]} campaign={null} isMember />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const sheet = screen.getByRole('region', { name: 'Fiche Maillot HYDER' });
    expect(sheet).toHaveTextContent('Coupe ajustée');
    expect(sheet).not.toHaveTextContent(/custom|sleeve|MaiManLonHO|slim fit/i);
    expect(within(sheet).getByRole('link', { name: /catalogue/i })).toHaveAttribute('href', '/le-club/equipement');
  });

  it('adds a size and a quantity to the order form and shows the bar with the total', () => {
    render(<ProductDetail product={jersey} equipment={equipment} campaign={null} isMember />);
    expect(screen.queryByLabelText('Votre bon de commande')).toBeNull();

    expect(screen.getByRole('button', { name: /^S\s*Épuisé$/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^L\s*5 en stock$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Plus' }));
    expect(screen.getByText(/159,00 €/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ajouter au bon de commande/i }));

    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('Maillot été (L)'));
    const bar = screen.getByLabelText('Votre bon de commande');
    expect(bar).toHaveTextContent('2 articles');
    expect(bar).toHaveTextContent('159,00 €');
    expect(within(bar).getByRole('link', { name: /voir le bon et payer/i })).toHaveAttribute('href', '/checkout');
    expect(JSON.parse(window.localStorage.getItem('blanmont-cart-v1') as string)).toEqual([
      { productId: 'j1', size: 'L', quantity: 2 },
    ]);
  });

  it('cannot add more than the stock holds, counting what is already in the cart', () => {
    render(<ProductDetail product={jersey} equipment={equipment} campaign={null} isMember />);
    fireEvent.click(screen.getByRole('button', { name: /^M\s*1 en stock$/ }));
    expect(screen.getByRole('button', { name: 'Plus' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /ajouter au bon de commande/i }));
    expect(screen.getByRole('button', { name: /^M\s*Épuisé$/ })).toBeDisabled();
  });

  it('offers every size through the open group order, including the sold-out ones', () => {
    render(<ProductDetail product={bibs} equipment={equipment} campaign={campaign} isMember />);
    const size = screen.getByRole('button', { name: /^S\s*Commande groupée$/ });
    expect(size).toBeEnabled();
    expect(screen.getByText(/part dans la commande groupée « hiver »/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ajouter au bon de commande/i }));
    expect(screen.getByLabelText('Votre bon de commande')).toHaveTextContent('60,00 €');
  });

  it('tells a visitor that the login comes at payment time and that the cart is kept', () => {
    render(<ProductDetail product={jersey} equipment={equipment} campaign={null} isMember={false} />);
    fireEvent.click(screen.getByRole('button', { name: /ajouter au bon de commande/i }));
    expect(screen.getByLabelText('Votre bon de commande')).toHaveTextContent(/connexion demandée avant le paiement/i);
  });

  it('opens the Gobik size guide directly from the product page', () => {
    render(<ProductDetail product={jersey} equipment={equipment} campaign={null} isMember />);
    fireEvent.click(screen.getByRole('button', { name: /guide des tailles gobik/i }));
    expect(screen.getByText('Guide des tailles ouvert')).toBeInTheDocument();
  });
});
