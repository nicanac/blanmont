/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ConfidentialitePage from '@/app/confidentialite/page';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/components/consent/OpenCookiePreferencesButton', () => ({
  default: () => <button type="button">Préférences cookies</button>,
}));

describe('/confidentialite cartouche title', () => {
  it('uses the sentence-case title and a French, hyphenating h1', () => {
    render(<ConfidentialitePage />);

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Politique de confidentialité');
    expect(h1.getAttribute('lang')).toBe('fr');
    expect(h1.className).toContain('hyphens-auto');
  });

  it('prints the cookie categories as non-wrapping Badges (#324)', () => {
    render(<ConfidentialitePage />);
    const essential = screen.getAllByText('Essentiel');
    expect(essential).toHaveLength(2);
    for (const chip of essential) {
      expect(chip.parentElement!.className).toContain('whitespace-nowrap');
      expect(chip.parentElement!.className).toContain('text-vert-strong');
    }
    const analytics = screen.getByText('Analytique (optionnel)').parentElement as HTMLElement;
    expect(analytics.className).toContain('whitespace-nowrap');
    // Amber is never text on paper: the warning Badge uses ambre-ink.
    expect(analytics.className).toContain('text-ambre-ink');
    expect(analytics.className).not.toMatch(/(^|\s)text-ambre(\s|$)/);
  });

  it('lists the collected data in one table with purpose, retention and collection condition', () => {
    render(<ConfidentialitePage />);
    const table = screen.getByRole('table', { name: /Données collectées, finalités, conservation et condition de collecte/ });
    for (const col of ['Donnée', 'Personnes', 'Finalité et garanties', 'Conservation', 'Collecte']) {
      expect(within(table).getByRole('columnheader', { name: col })).toBeInTheDocument();
    }
    expect(within(table).getByRole('rowheader', { name: 'Adresse IP' })).toBeInTheDocument();
    // The legal text is kept, only restructured.
    expect(within(table).getByText(/Aucune adresse IP complète n.est persistée/)).toBeInTheDocument();
    expect(within(table).getByText(/gestion des pelotons et du classement Carré Vert/)).toBeInTheDocument();
    expect(within(table).getAllByText('Avec votre accord')).toHaveLength(2);
  });

  it('has a sommaire linking to every numbered section', () => {
    const { container } = render(<ConfidentialitePage />);
    const nav = screen.getByRole('navigation', { name: 'Sommaire' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(4);
    for (const link of links) {
      const id = link.getAttribute('href')!.slice(1);
      expect(container.querySelector(`section#${id}`)).not.toBeNull();
    }
    expect(screen.getByRole('region', { name: /2\. Données collectées et finalités/ })).toBeInTheDocument();
  });
});

