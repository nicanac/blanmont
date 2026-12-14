/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { SheetHeader, minSheetWidthCqi } from '@/app/components/carte/SheetHeader';

describe('SheetHeader Component (app/components/carte/SheetHeader.tsx)', () => {
  it('renders title, description and sheet name in cartouche', () => {
    render(
      <SheetHeader
        sheet="Parcours & GPX"
        title="Les Parcours du Peloton"
        description="Catalogue officiel des traces du club."
      />
    );

    expect(screen.getByText('Les Parcours du Peloton')).toBeDefined();
    expect(screen.getByText('Catalogue officiel des traces du club.')).toBeDefined();
    expect(screen.getByText(/Parcours & GPX/)).toBeDefined();
  });

  it('prints the title badge beside the h1, outside the heading', () => {
    render(<SheetHeader sheet="Boutique" title="Commandes" titleBadge={<span>3 à payer</span>} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Commandes$/);
    expect(screen.getByText('3 à payer')).toBeInTheDocument();
  });

  it('renders legend rows when provided', () => {
    render(
      <SheetHeader
        sheet="Calendrier"
        title="Calendrier des sorties"
        legend={[
          { term: 'Prochaine sortie', value: '26 septembre', hint: 'Départ 8h30' },
          { term: 'Total sorties', value: '45' },
        ]}
      />
    );

    expect(screen.getByText('Prochaine sortie')).toBeDefined();
    expect(screen.getByText('26 septembre')).toBeDefined();
    expect(screen.getByText('Départ 8h30')).toBeDefined();
    expect(screen.getByText('Total sorties')).toBeDefined();
    expect(screen.getByText('45')).toBeDefined();
  });

  it('renders actions and custom children', () => {
    render(
      <SheetHeader
        sheet="Sondage"
        title="Sondage du weekend"
        actions={<button data-testid="action-btn">Voter</button>}
      >
        <span data-testid="child-element">Informations supplémentaires</span>
      </SheetHeader>
    );

    expect(screen.getByTestId('action-btn')).toBeDefined();
    expect(screen.getByTestId('child-element')).toBeDefined();
  });

  it('prints the main footer after the legend on phones and under the main column from lg', () => {
    const { container } = render(
      <SheetHeader
        sheet="Sondage"
        title="Sondage du weekend"
        legend={[{ term: 'Samedi', value: '6 membres' }]}
        legendFooter={<a href="/gpx">GPX</a>}
        mainFooter={<p>Liste des participants</p>}
      >
        <span>Vote</span>
      </SheetHeader>
    );

    const footer = container.querySelector('[data-slot="sheet-main-footer"]') as HTMLElement;
    // Source order = phone order: main column, legend (with its footer), then the main footer.
    const gpx = screen.getByRole('link', { name: 'GPX' });
    expect(gpx.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(footer).toHaveTextContent('Liste des participants');
    // From lg: footer on row 2 of the main column, legend spanning both rows on the right.
    expect(footer.className).toContain('lg:col-start-1');
    expect(footer.className).toContain('lg:row-start-2');
    const legend = container.querySelector('dl')!.parentElement!;
    expect(legend.className).toContain('lg:row-span-2');
  });

  it('keeps the main footer full width when there is no legend', () => {
    const { container } = render(
      <SheetHeader sheet="Sondage" title="Sondage" mainFooter={<p>Liste</p>} />
    );

    const footer = container.querySelector('[data-slot="sheet-main-footer"]') as HTMLElement;
    expect(footer.className).toContain('lg:col-span-12');
    expect(footer.className).not.toContain('lg:row-start-2');
  });

  it('renders with different color tones (vert, rouge, nuit)', () => {
    const { container: vertContainer } = render(
      <SheetHeader sheet="Carré Vert" title="Le Carré Vert" tone="vert" />
    );
    expect(vertContainer.innerHTML).toContain('bg-vert');

    const { container: rougeContainer } = render(
      <SheetHeader sheet="Vitesse" title="Groupe A" tone="rouge" />
    );
    expect(rougeContainer.innerHTML).toContain('bg-brand');

    const { container: nuitContainer } = render(
      <SheetHeader sheet="Nuit" title="Sortie Nocturne" tone="nuit" />
    );
    expect(nuitContainer.innerHTML).toContain('bg-ink');
  });

  it('embeds the territory relief map preview', () => {
    const { container } = render(
      <SheetHeader sheet="Territoire" title="Vue Territoire" focus={{ x: 60, y: 40 }} />
    );

    expect(container.querySelector('.carte-relief')).not.toBeNull();
  });

  it('lets the display title break long French words instead of overflowing the panel', () => {
    render(<SheetHeader sheet="Confidentialité" title="Confidentialité" />);

    const h1 = screen.getByRole('heading', { level: 1 });
    // lang="fr" is what makes hyphens-auto pick French hyphenation (« confiden-tialité »).
    expect(h1.getAttribute('lang')).toBe('fr');
    expect(h1.className).toContain('hyphens-auto');
    // Safety net when a browser has no fr hyphenation dictionary: break only a word that cannot
    // fit (wrap-anywhere also split « PELOTON » into « PELO-/TON »).
    expect(h1.className).toContain('wrap-break-word');
    expect(h1.className).toContain('[hyphenate-limit-chars:10_4_4]');
    expect(h1.className).toContain('min-w-0');
    // The text column that holds the title must be allowed to shrink in the grid.
    expect(h1.parentElement?.className).toContain('min-w-0');
  });

  it('keeps the same long-word handling on the lg size', () => {
    render(<SheetHeader sheet="Statistiques" title="Statistiques" size="lg" />);

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.className).toContain('hyphens-auto');
    expect(h1.className).toContain('wrap-break-word');
  });

  it('computes a full-bleed minimum sheet width for centered, off-center, and extreme focusX', () => {
    expect(minSheetWidthCqi(50)).toBe(101);
    expect(minSheetWidthCqi(62)).toBe(133);
    expect(minSheetWidthCqi(36)).toBe(140);
    expect(minSheetWidthCqi(62)).toBe(minSheetWidthCqi(38));

    expect(minSheetWidthCqi(0)).toBe(1001);
    expect(minSheetWidthCqi(100)).toBe(1001);
    expect(minSheetWidthCqi(-10)).toBe(1001);
    expect(minSheetWidthCqi(120)).toBe(1001);

    const bandWidth = 2110;
    for (const x of [36, 50, 58, 60, 62]) {
      const sheet = Math.max(2300, (minSheetWidthCqi(x) / 100) * bandWidth);
      const left = bandWidth / 2 - sheet * (x / 100);
      const right = bandWidth / 2 + sheet * (1 - x / 100);
      expect(left).toBeLessThanOrEqual(0);
      expect(right).toBeGreaterThanOrEqual(bandWidth);
    }
  });

  it('configures the map band as an inline-size container with focus-derived --sheet-min', () => {
    const { container: leaderboardContainer } = render(
      <SheetHeader sheet="Carré Vert 2025" title="Le Carré Vert 2025" focus={{ x: 62, y: 52 }} />
    );
    const band = leaderboardContainer.querySelector('[data-sheet-band]') as HTMLElement;
    expect(band).not.toBeNull();
    expect(band.className).toContain('@container');
    expect(band.className).toContain('[--sheet:max(1500px,var(--sheet-min))]');
    expect(band.className).toContain('sm:[--sheet:max(2300px,var(--sheet-min))]');
    expect(band.style.getPropertyValue('--sheet-min')).toBe('133cqi');

    const { container: defaultContainer } = render(
      <SheetHeader sheet="Contact" title="Contact" />
    );
    const defaultBand = defaultContainer.querySelector('[data-sheet-band]') as HTMLElement;
    expect(defaultBand.style.getPropertyValue('--sheet-min')).toBe('101cqi');
  });
});
