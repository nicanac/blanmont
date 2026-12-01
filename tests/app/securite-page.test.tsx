/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import SecuritePage from '@/app/securite/page';

describe('/securite composition (#349)', () => {
  it('prints each crash-protocol title once, as an item of a numbered list', () => {
    const { container } = render(<SecuritePage />);
    const section = container.querySelector('#urgence') as HTMLElement;
    const list = section.querySelector('ol') as HTMLElement;
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    for (const title of ['Protéger', 'Casque intouchable', 'Alerte 112', 'Fiche ICE']) {
      // Heading once; no second uppercase copy of the label in the same item.
      expect(within(section).getAllByText(title, { exact: true })).toHaveLength(1);
    }
  });

  it('lists the four relay beats and the signals as lists, not card grids', () => {
    const { container } = render(<SecuritePage />);
    expect(container.querySelector('#relais ol')?.children).toHaveLength(4);
    expect(container.querySelectorAll('#signaux ul > li').length).toBeGreaterThanOrEqual(8);
    // No bordered shadow cards left below the article section.
    expect(container.querySelectorAll('#signaux .shadow-xs, #relais .shadow-xs, #urgence ol .shadow-xs, #materiel .shadow-xs')).toHaveLength(0);
  });

  it('renders the three checklists as columns of checks', () => {
    render(<SecuritePage />);
    for (const title of ['Atelier (avant le départ)', 'Sacoche (autonomie)', 'Sur le cycliste']) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }
    expect(screen.getByText('Freinage')).toBeInTheDocument();
  });

  it('filters the signals with the same round pills as /blog (#324)', () => {
    render(<SecuritePage />);
    const pills = screen.getAllByRole('button', { pressed: false }).concat(screen.getAllByRole('button', { pressed: true }));
    const labels = ['Tous (8)', 'Chaussée', 'Trafic', 'Peloton'];
    for (const label of labels) {
      const pill = pills.find((b) => b.textContent === label);
      expect(pill, label).toBeDefined();
      expect(pill!.className).toContain('rounded-full');
      expect(pill!.className).not.toContain('rounded-md');
    }
    expect(screen.getByRole('button', { name: 'Tous (8)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the 112 chip as a non-wrapping warning Badge with accessible ink (#324)', () => {
    render(<SecuritePage />);
    const chip = screen.getByText('Appel d’urgence : 112').parentElement as HTMLElement;
    expect(chip.className).toContain('whitespace-nowrap');
    expect(chip.className).toContain('text-ambre-ink');
  });
});
