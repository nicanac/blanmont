/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const submit = vi.fn();
const replace = vi.fn();
let search = '';
vi.mock('@/app/checkout/actions', () => ({ submitEquipmentOrderAction: (...a: unknown[]) => submit(...a) }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ replace }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/lib/qrcode', () => ({ generateQrCodeSvg: vi.fn().mockResolvedValue('<svg></svg>') }));

import CheckoutClient from '@/app/checkout/CheckoutClient';
import { resetCartStore } from '@/app/lib/shop/useCart';
import { toPaymentInfo } from '@/app/lib/payments/settings';

const NO_ACCOUNT = toPaymentInfo(null);

const jersey = {
  id: 'm1',
  name: 'Maillot été',
  category: 'Maillot',
  description: 'd',
  price: 79.5,
  sizes: ['S', 'M', 'L'],
  stock: { S: 0, M: 1, L: 5 },
  imageUrl: '',
  isAvailable: true,
};
const bibs = { ...jersey, id: 'b1', name: 'Cuissard', price: 20, stock: { S: 3, M: 3, L: 3 } };
const equipment = [jersey, bibs];
const campaign = { id: 'c1', title: 'Hiver', closesAt: '2026-12-12T19:00:00.000Z', equipmentIds: ['m1'] };
const placedResult = { success: true, orderId: 'abcdef123456', total: 79.5, paymentReference: '123456789002', epcPayload: null };

function seedCart(lines: { productId: string; size: string; quantity: number }[]): void {
  window.localStorage.setItem('blanmont-cart-v1', JSON.stringify(lines));
  resetCartStore();
}

beforeEach(() => {
  submit.mockReset();
  replace.mockReset();
  search = '';
  window.localStorage.clear();
  resetCartStore();
});

describe('CheckoutClient', () => {
  it('shows an empty state with the way back to the catalogue', () => {
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    expect(screen.getByText(/votre bon est vide/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voir l.équipement/i })).toHaveAttribute('href', '/le-club/equipement');
  });

  it('lists the cart lines with their total, the member name and no name/email inputs', () => {
    seedCart([
      { productId: 'm1', size: 'L', quantity: 3 },
      { productId: 'b1', size: 'M', quantity: 1 },
    ]);
    render(<CheckoutClient memberName="Jean Martin" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    expect(screen.getByText('Jean Martin')).toBeInTheDocument();
    expect(screen.queryByLabelText(/adresse email/i)).toBeNull();
    expect(screen.getByText('Maillot été')).toBeInTheDocument();
    expect(screen.getByText('Cuissard')).toBeInTheDocument();
    expect(screen.getAllByText(/258,50 €/).length).toBeGreaterThan(0); // 3 × 79,50 + 20
    expect(screen.getByText(/aucune commande groupée ouverte/i)).toBeInTheDocument();
  });

  it('defaults to the group order when it covers every line, and submits it', async () => {
    seedCart([{ productId: 'm1', size: 'S', quantity: 1 }]); // no stock in S: only the group order can serve it
    submit.mockResolvedValue(placedResult);
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={campaign} payment={NO_ACCOUNT} />);

    expect(screen.getByRole('radio', { name: /commande groupée « hiver »/i })).toBeChecked();
    expect(screen.getByText(/clôture le 12 décembre 2026/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /commander et payer/i }));

    await waitFor(() => expect(screen.getByText('+++123/4567/89002+++')).toBeInTheDocument());
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ productId: 'm1', size: 'S', quantity: 1 }], source: 'campaign', campaignId: 'c1' })
    );
    // The order is saved: success status (no order id), payment card, recap, empty cart, no second submit.
    expect(screen.getByRole('status')).toHaveTextContent(/commande enregistrée\. payez-la/i);
    expect(screen.queryByText(/réf\./)).toBeNull();
    expect(screen.getAllByRole('link', { name: /continuer mes achats/i })).toHaveLength(1);
    expect(screen.getByText(/bientôt disponibles/)).toBeInTheDocument();
    expect(screen.getByText(/Espèces acceptées auprès du trésorier/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /suivre ma commande/i })).toHaveAttribute('href', '/profile/commandes');
    expect(within(screen.getByLabelText('Récapitulatif')).getByText('Maillot été')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /commander et payer/i })).toBeNull();
    expect(window.localStorage.getItem('blanmont-cart-v1')).toBeNull();
  });

  it('stock mode: flags a line the stock cannot serve and blocks the order until it is fixed', () => {
    seedCart([{ productId: 'm1', size: 'M', quantity: 1 }]);
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    expect(screen.getByRole('button', { name: /commander et payer/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Plus, Maillot été taille M$/ })).toBeDisabled(); // 1 in stock, 1 in cart

    act(() => seedCart([{ productId: 'm1', size: 'S', quantity: 1 }])); // 0 in stock
    expect(screen.getByRole('alert')).toHaveTextContent(/stock insuffisant : 0 en stock/i);
    expect(screen.getByRole('button', { name: /commander et payer/i })).toBeDisabled();
  });

  it('changes a quantity and removes a line', () => {
    seedCart([
      { productId: 'm1', size: 'L', quantity: 1 },
      { productId: 'b1', size: 'M', quantity: 1 },
    ]);
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    fireEvent.click(screen.getByRole('button', { name: /^Plus, Maillot été taille L$/ }));
    expect(screen.getAllByText(/159,00 €/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /retirer cuissard taille m/i }));
    expect(screen.queryByText('Cuissard')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('blanmont-cart-v1') as string)).toEqual([
      { productId: 'm1', size: 'L', quantity: 2 },
    ]);
  });

  it('keeps the cart and says why when the server refuses the order', async () => {
    seedCart([{ productId: 'b1', size: 'M', quantity: 1 }]);
    submit.mockResolvedValue({ success: false, error: 'Stock insuffisant : Cuissard (M)' });
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    fireEvent.click(screen.getByRole('button', { name: /commander et payer/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuffisant : Cuissard (M)');
    expect(window.localStorage.getItem('blanmont-cart-v1')).not.toBeNull();
    expect(screen.getByRole('button', { name: /commander et payer/i })).toBeEnabled();
  });

  it('turns an old shared link into a cart line, then cleans the URL', async () => {
    search = 'product=b1&size=M&qty=2';
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={NO_ACCOUNT} />);
    await waitFor(() => expect(screen.getByText('Cuissard')).toBeInTheDocument());
    expect(replace).toHaveBeenCalledWith('/checkout');
    expect(JSON.parse(window.localStorage.getItem('blanmont-cart-v1') as string)).toEqual([
      { productId: 'b1', size: 'M', quantity: 2 },
    ]);
  });

  it('shows the club pickup place and payment options set in the back office', () => {
    seedCart([{ productId: 'b1', size: 'M', quantity: 1 }]);
    const payment = toPaymentInfo({
      beneficiary: 'CC Blanmont',
      iban: 'BE68539007547034',
      cashEnabled: false,
      pickupPlace: 'Local du club',
    });
    render(<CheckoutClient memberName="Jean" equipment={equipment} campaign={null} payment={payment} />);
    expect(screen.getAllByText('Local du club').length).toBeGreaterThan(0);
    expect(screen.getByText(/un QR code de virement/)).toBeInTheDocument();
    expect(screen.queryByText(/Espèces/)).toBeNull();
  });
});
