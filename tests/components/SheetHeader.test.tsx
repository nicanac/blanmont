/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { SheetHeader } from '@/app/components/carte/SheetHeader';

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
    // Safety net when a browser has no fr hyphenation dictionary.
    expect(h1.className).toContain('wrap-anywhere');
    expect(h1.className).toContain('min-w-0');
    // The text column that holds the title must be allowed to shrink in the grid.
    expect(h1.parentElement?.className).toContain('min-w-0');
  });

  it('keeps the same long-word handling on the lg size', () => {
    render(<SheetHeader sheet="Statistiques" title="Statistiques" size="lg" />);

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.className).toContain('hyphens-auto');
    expect(h1.className).toContain('wrap-anywhere');
  });
});
