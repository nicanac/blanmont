/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/app/components/equipment/GobikSizeGuide', () => ({ default: () => null }));

import EquipementCatalogue from '@/app/(public)/le-club/equipement/EquipementCatalogue';
import type { Equipment } from '@/app/types/equipment';

const base = { description: 'Description. Code: X', sizes: ['S', 'M', 'L'], imageUrl: '/images/equipment/x.jpg', gallery: [] };
const socks: Equipment = {
  ...base, id: 'socks', name: 'Chaussettes du club', category: 'Accessoire', price: 12,
  stock: { S: 4, M: 6, L: 3 }, isAvailable: true, productCode: 'Chaussettes',
};
const hidden: Equipment = {
  ...base, id: 'hidden', name: 'Cuissard masqué', category: 'Short', price: 90,
  stock: { S: 2, M: 0, L: 0 }, isAvailable: false,
};
const empty: Equipment = {
  ...base, id: 'empty', name: 'Maillot épuisé', category: 'Maillot', price: 83.5,
  stock: { S: 0, M: 0, L: 0 }, isAvailable: true, gobikReference: 'SHORT SLEEVE JERSEY CX PRO MEN CUSTOM',
};
const campaign = { id: 'c1', title: 'Hiver', closesAt: '2026-12-12T19:00:00.000Z', equipmentIds: ['empty', 'socks'] };

// jsdom does not implement scrollIntoView
Element.prototype.scrollIntoView = vi.fn();

const card = (name: string) => screen.getByRole('heading', { name }).closest('article') as HTMLElement;

describe('EquipementCatalogue', () => {
  it('renders the live catalogue at once, with the item count', () => {
    render(<EquipementCatalogue equipment={[socks, hidden, empty]} campaign={null} />);
    expect(screen.getByRole('status')).toHaveTextContent('3 articles');
  });

  it('never shows Épuisé next to stock chips, and shows one Tous pill', () => {
    render(<EquipementCatalogue equipment={[socks, hidden, empty]} campaign={null} />);
    const stocked = card('Chaussettes du club');
    expect(within(stocked).queryByText('Épuisé')).toBeNull();
    expect(within(stocked).getByText('S · 4')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Tous' })).toHaveLength(1);
  });

  it('reads Épuisé at zero stock and Indisponible when hidden, without an order action', () => {
    render(<EquipementCatalogue equipment={[socks, hidden, empty]} campaign={null} />);
    expect(within(card('Maillot épuisé')).getByText('Épuisé')).toBeInTheDocument();
    expect(within(card('Cuissard masqué')).getByText('Indisponible')).toBeInTheDocument();
    expect(within(card('Cuissard masqué')).queryByText('Commander')).toBeNull();
    expect(within(card('Cuissard masqué')).queryByText('En stock')).toBeNull();
    expect(within(card('Chaussettes du club')).getByText('Commander')).toBeInTheDocument();
  });

  it('shows the French description, not the supplier reference or the internal code', () => {
    render(<EquipementCatalogue equipment={[empty]} campaign={null} />);
    expect(screen.getByText('Description.')).toBeInTheDocument();
    expect(screen.queryByText(/CUSTOM|\bMEN\b/)).toBeNull();
  });

  it('formats prices with a decimal comma', () => {
    render(<EquipementCatalogue equipment={[empty]} campaign={null} />);
    expect(screen.getByText('83,50 €')).toBeInTheDocument();
  });

  it('has one campaign action that filters to the campaign items, and no Checkout wording', () => {
    render(<EquipementCatalogue equipment={[socks, hidden, empty]} campaign={campaign} />);
    expect(screen.queryByText(/checkout/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 2 articles' }));
    expect(screen.queryByRole('heading', { name: 'Cuissard masqué' })).toBeNull();
    expect(within(card('Maillot épuisé')).getByText('Commande groupée')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Afficher tout le catalogue' })).toBeInTheDocument();
  });

  it('names the item when the group order covers a single one', () => {
    render(<EquipementCatalogue equipment={[socks, empty]} campaign={{ ...campaign, equipmentIds: ['socks'] }} />);
    expect(screen.getByRole('link', { name: 'Commander Chaussettes du club' })).toHaveAttribute(
      'href',
      '/checkout?product=socks'
    );
  });

  it('opens the order sheet without order actions for an article that cannot be ordered', () => {
    render(<EquipementCatalogue equipment={[socks, hidden]} campaign={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voir la fiche de Cuissard masqué' }));
    expect(screen.queryByText('Confirmer la commande par email')).toBeNull();
    expect(screen.getByText(/pas disponible à la commande/)).toBeInTheDocument();
  });
});
