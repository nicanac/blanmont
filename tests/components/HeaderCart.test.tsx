/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let pathname = '/le-club/equipement';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

import HeaderCart from '@/app/components/shop/HeaderCart';
import { resetCartStore, useCart } from '@/app/lib/shop/useCart';
import { resetCatalogueCache } from '@/app/lib/shop/useCatalogue';

const base = { description: 'd', imageUrl: '', isAvailable: true, sizes: ['S', 'M', 'L'], stock: {} };
const catalogue = [
  { ...base, id: 'j1', name: 'Maillot été', category: 'Maillot', price: 79.5 },
  { ...base, id: 'b1', name: 'Cuissard long', category: 'Cuissard', price: 60 },
];

const fetchMock = vi.fn();

/** Puts lines in the order form the way the shop pages do. */
function Filler({ lines }: { lines: Array<{ productId: string; size: string; quantity: number }> }): null {
  const { add } = useCart();
  React.useEffect(() => {
    lines.forEach(add);
  }, [add, lines]);
  return null;
}

beforeEach(() => {
  pathname = '/le-club/equipement';
  window.localStorage.clear();
  resetCartStore();
  resetCatalogueCache();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => catalogue });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const fill = (lines: Array<{ productId: string; size: string; quantity: number }>): void => {
  window.localStorage.setItem('blanmont-cart-v1', JSON.stringify(lines));
  resetCartStore();
};

describe('HeaderCart', () => {
  it('renders nothing while the order form is empty and does not fetch the catalogue', () => {
    const { container } = render(<HeaderCart />);
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the pieces count on the button once something is ordered', () => {
    fill([
      { productId: 'j1', size: 'M', quantity: 2 },
      { productId: 'b1', size: 'L', quantity: 1 },
    ]);
    render(<HeaderCart />);
    expect(screen.getByRole('button', { name: 'Mon bon de commande, 3 articles' })).toBeInTheDocument();
  });

  it('appears when an article is added after the first render', async () => {
    const { container } = render(
      <>
        <HeaderCart />
        <Filler lines={[{ productId: 'j1', size: 'M', quantity: 1 }]} />
      </>
    );
    await waitFor(() =>
      expect(within(container).getByRole('button', { name: 'Mon bon de commande, 1 article' })).toBeInTheDocument()
    );
  });

  it('lists each article with size, quantity, line price and the total', async () => {
    fill([
      { productId: 'j1', size: 'M', quantity: 2 },
      { productId: 'b1', size: 'L', quantity: 1 },
    ]);
    render(<HeaderCart />);
    fireEvent.click(screen.getByRole('button', { name: /Mon bon de commande/ }));

    const list = await screen.findByRole('list');
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Maillot été')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Taille M · 2 × 79,50 €')).toBeInTheDocument();
    expect(within(rows[0]).getByText('159,00 €')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Taille L · 1 × 60,00 €')).toBeInTheDocument();
    expect(screen.getByText('219,00 €')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voir le bon et payer/ })).toHaveAttribute('href', '/checkout');
  });

  it('removes a line from the order form', async () => {
    fill([
      { productId: 'j1', size: 'M', quantity: 2 },
      { productId: 'b1', size: 'L', quantity: 1 },
    ]);
    render(<HeaderCart />);
    fireEvent.click(screen.getByRole('button', { name: /Mon bon de commande/ }));
    await screen.findByRole('list');

    fireEvent.click(screen.getByRole('button', { name: 'Retirer Maillot été, taille M, du bon' }));
    expect(screen.queryByText('Maillot été')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mon bon de commande, 1 article' })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('blanmont-cart-v1') ?? '[]')).toEqual([
      { productId: 'b1', size: 'L', quantity: 1 },
    ]);
  });

  it('keeps the way to pay when the catalogue cannot be loaded', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => null });
    fill([{ productId: 'j1', size: 'M', quantity: 1 }]);
    render(<HeaderCart />);
    fireEvent.click(screen.getByRole('button', { name: /Mon bon de commande/ }));

    expect(await screen.findByText(/détail n’est pas disponible/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voir le bon et payer/ })).toHaveAttribute('href', '/checkout');
  });

  it('hides on /checkout, which already shows the whole order form', async () => {
    pathname = '/checkout';
    fill([{ productId: 'j1', size: 'M', quantity: 1 }]);
    const { container } = render(<HeaderCart />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
