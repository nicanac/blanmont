/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import EquipmentCatalogue from '@/app/(public)/le-club/equipement/EquipmentCatalogue';
import { resetCartStore } from '@/app/lib/shop/useCart';

beforeEach(() => {
  window.localStorage.clear();
  resetCartStore();
});

const base = { description: 'd', imageUrl: '', isAvailable: true, sizes: ['S', 'M', 'L'] };
const jersey = { ...base, id: 'j1', name: 'Maillot été', category: 'Maillot', price: 79.5, stock: { S: 0, M: 1, L: 5 } };
const bibs = { ...base, id: 'b1', name: 'Cuissard long', category: 'Cuissard', price: 60, stock: { S: 0, M: 0, L: 0 } };
const vest = { ...base, id: 'v1', name: 'Veste', category: 'Veste', price: 105, stock: { S: 0, M: 0, L: 0 } };
const equipment = [jersey, bibs, vest];
const campaign = { id: 'c1', title: 'Hiver', closesAt: '2026-12-12T19:00:00.000Z', equipmentIds: ['b1'] };

describe('EquipmentCatalogue', () => {
  it('shows each article with its price, stock per size, out-of-stock mark, and links to its own page (#511)', () => {
    render(<EquipmentCatalogue equipment={equipment} campaign={null} isMember />);
    const card = screen.getByRole('heading', { name: 'Maillot été' }).closest('article') as HTMLElement;
    expect(within(card).getByRole('link', { name: 'Maillot été' })).toHaveAttribute('href', '/le-club/equipement/j1');
    expect(within(card).getByText(/79,50 €/)).toBeInTheDocument();
    expect(within(card).getByText('S–L')).toBeInTheDocument();
    const run = within(card).getByRole('list', { name: 'Tailles' });
    expect(within(run).getByText('L : 5 en stock')).toBeInTheDocument();
    expect(within(run).getByText('M : 1 en stock')).toBeInTheDocument();
    expect(within(run).getByText('S : épuisé')).toBeInTheDocument();
    // The run is fixed XS → 3XL on every card, so cards line up.
    expect(within(run).getAllByRole('listitem')).toHaveLength(7);
    expect(within(run).getByText('XL : pas fabriqué dans ce modèle')).toBeInTheDocument();
    const out = screen.getByRole('heading', { name: 'Veste' }).closest('article') as HTMLElement;
    expect(within(out).getByRole('link', { name: 'Veste' })).toHaveAttribute('href', '/le-club/equipement/v1');
    expect(within(out).getByText('Épuisé')).toBeInTheDocument();
    expect(within(out).getByText(/pas de stock/i)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the supplier reference and the internal code out of the public cards', () => {
    const raw = {
      ...jersey,
      id: 'r1',
      name: 'Maillot HYDER',
      description: 'Maillot manche longue HYDER. Code: MaiManLonHO',
      gobikReference: 'LONG SLEEVE JERSEY HYDER MEN CUSTOM',
      productCode: 'MaiManLonHO',
      cut: 'Slim fit',
    };
    render(<EquipmentCatalogue equipment={[raw]} campaign={null} isMember />);
    const card = screen.getByRole('heading', { name: 'Maillot HYDER' }).closest('article') as HTMLElement;
    expect(card).toHaveTextContent('Maillot manche longue HYDER.');
    expect(card).not.toHaveTextContent(/custom|sleeve|MaiManLonHO|code/i);
  });

  it('shows the 2027 catalogue photo of an article without an uploaded one', () => {
    render(<EquipmentCatalogue equipment={[{ ...jersey, productCode: 'MaiCXPRO' }, bibs]} campaign={null} isMember />);
    expect(screen.getByRole('img', { name: 'Maillot été' }).getAttribute('src')).toContain('MaiCXPRO.jpg');
    expect(screen.queryByRole('img', { name: 'Cuissard long' })).toBeNull();
  });

  it('draws a placeholder per garment without writing a code over the labels', () => {
    const sock = { ...jersey, id: 's1', name: 'Chaussettes club', category: 'Accessoire', productCode: 'ChausClub' };
    const { container } = render(<EquipmentCatalogue equipment={[sock]} campaign={null} isMember />);
    const art = container.querySelector('article [aria-hidden="true"] svg') as SVGElement;
    expect(art.querySelector('rect[width="48"]')).not.toBeNull(); // the ribbed cuff of a sock, not a jersey chest band
    expect(container.querySelector('article')).not.toHaveTextContent('ChausClub');
  });

  it('presents the club kit as a flat section: semiwide headline, no icon tiles, sentence-case h3', () => {
    render(<EquipmentCatalogue equipment={equipment} campaign={null} isMember />);
    const section = screen.getByRole('region', { name: 'Une tenue club pensée pour durer' });
    const title = within(section).getByRole('heading', { level: 2 });
    expect(title.className).toMatch(/font-semiwide/);
    expect(title.className).toMatch(/uppercase/);
    expect(section.querySelector('svg')).toBeNull();
    expect(within(section).getByRole('heading', { level: 3, name: 'Essayage et échantillons' })).toBeInTheDocument();
    expect(within(section).getByRole('heading', { level: 3, name: 'Peaux de chamois K10 et K9' })).toBeInTheDocument();
    expect(section).toHaveTextContent('a choisi Gobik');
    expect(section.className).toMatch(/dark:bg-night-2/);
  });

  it('filters by category chips with counts, search, availability and active filter pills (#510)', () => {
    render(<EquipmentCatalogue equipment={equipment} campaign={null} isMember />);
    const categoryGroup = screen.getByRole('group', { name: 'Filtrer par catégorie' });
    fireEvent.click(within(categoryGroup).getByRole('button', { name: 'Cuissard 1' }));
    expect(within(categoryGroup).getByRole('button', { name: 'Cuissard 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre de catégorie' }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    fireEvent.click(screen.getByRole('checkbox', { name: /seulement ce que je peux commander/i }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Maillot été')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tout effacer/i }));
    expect(screen.getAllByRole('article')).toHaveLength(3);
    fireEvent.change(screen.getByRole('searchbox', { name: /rechercher un article/i }), {
      target: { value: 'ete' },
    });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Maillot été')).toBeInTheDocument();
  });

  it('opens the phone « Filtres » drawer with wrapped category chips and live result count (#510)', () => {
    render(<EquipmentCatalogue equipment={equipment} campaign={null} isMember />);
    fireEvent.click(screen.getByRole('button', { name: /^Filtres/ }));
    const drawer = screen.getByRole('dialog', { name: 'Filtres' });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Veste 1' }));
    expect(within(drawer).getByRole('button', { name: 'Voir 1 article' })).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voir 1 article' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Filtres (1 actif)' })).toBeInTheDocument();
  });

  it('shows the open group order banner and filters to its articles', () => {
    render(<EquipmentCatalogue equipment={equipment} campaign={campaign} isMember />);
    expect(screen.getByLabelText('Commande groupée ouverte')).toHaveTextContent('Hiver');
    expect(screen.getByLabelText('Commande groupée ouverte')).toHaveTextContent(/12 décembre 2026/);

    fireEvent.click(screen.getByRole('button', { name: 'Voir ces articles' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Cuissard long' })).toHaveAttribute('href', '/le-club/equipement/b1');
  });
});

describe('EquipmentCatalogue group-order countdown', () => {
  it('draws the open order as a graduated strip with the days left', () => {
    const now = Date.parse('2026-12-07T19:00:00.000Z');
    vi.spyOn(Date, 'now').mockReturnValue(now);
    render(
      <EquipmentCatalogue
        equipment={equipment}
        campaign={{ ...campaign, opensAt: '2026-11-27T19:00:00.000Z' }}
        isMember
      />
    );
    expect(screen.getByText('Encore 5 jours pour commander')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Avancement de la commande groupée' });
    expect(bar).toHaveAttribute('aria-valuetext', '5 jours restants sur 15');
    vi.restoreAllMocks();
  });
});
