/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import AdminTracesPage from '@/app/admin/traces/page';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/admin/components/tours/adminTours', () => ({
  useAdminTours: () => ({ startTracesTour: vi.fn() }),
}));
vi.mock('@/app/admin/traces/components/EventTraceLinker', () => ({ default: () => null }));
vi.mock('@/app/admin/traces/components/TracesTutorialModal', () => ({ default: () => null }));
vi.mock('@/app/lib/firebase/traces', () => ({
  getTraces: vi.fn(async () => [
    { id: 't2', name: 'Blanmont Namur', start: 'Blanmont', end: 'Namur', distance: 87, elevation: 508, surfaceType: 'route', status: 'Done' },
    { id: 't1', name: 'Boucle d’Écaussinnes', start: 'Blanmont', end: 'Blanmont', distance: 0, surface: 'Gravel', status: 'To rate' },
  ]),
}));

describe('Admin traces page', () => {
  it('offers exactly three blocks: import (GPX or link), the platform catalogue and a manual add', async () => {
    const { container } = render(await AdminTracesPage());

    const grid = container.querySelector('#traces-action-grid') as HTMLElement;
    const cards = grid.querySelectorAll('a');
    expect(cards).toHaveLength(3);

    // The add-trace entry lives in the grid, no longer as a header button.
    const add = screen.getByRole('link', { name: /Ajouter une trace/i });
    expect(add.getAttribute('href')).toBe('/admin/add-trace');
    expect(grid.contains(add)).toBe(true);
    expect(screen.getAllByRole('link', { name: /Ajouter une trace/i })).toHaveLength(1);

    const imports = screen.getByRole('link', { name: /Importer un parcours/i });
    expect(imports.getAttribute('href')).toBe('/admin/traces/import');
    expect(imports.textContent).toMatch(/GPX/);
    expect(imports.textContent).toMatch(/Strava/);
    expect(imports.textContent).toMatch(/Komoot/);
    expect(imports.textContent).toMatch(/Garmin/);

    const platform = screen.getByRole('link', { name: /Prendre depuis la plateforme/i });
    expect(platform.getAttribute('href')).toBe('/traces');
  });

  it('lists every trace with an edit link to the back-office editor, sorted by name', async () => {
    render(await AdminTracesPage());

    const library = screen.getByRole('region', { name: 'Bibliothèque des traces' });
    expect(within(library).getByText('2 parcours au catalogue')).toBeInTheDocument();

    const rows = within(library).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.querySelector('p')?.textContent)).toEqual(['Blanmont Namur', 'Boucle d’Écaussinnes']);

    const edit = within(library).getByRole('link', { name: /Modifier.*Blanmont Namur/ });
    expect(edit).toHaveAttribute('href', '/admin/traces/t2/edit');
    expect(within(rows[0]).getByText('87 km')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Validé')).toBeInTheDocument();
    // An old record without a distance shows a dash, not « 0 km ».
    expect(within(rows[1]).getAllByText('—').length).toBeGreaterThan(0);
    expect(within(rows[1]).getByText('À évaluer')).toBeInTheDocument();
  });

  it('filters the library by name or place, accents ignored', async () => {
    render(await AdminTracesPage());
    const library = screen.getByRole('region', { name: 'Bibliothèque des traces' });

    fireEvent.change(within(library).getByRole('searchbox', { name: 'Rechercher un parcours' }), { target: { value: 'ecaus' } });
    expect(within(library).getByText('1 sur 2 parcours')).toBeInTheDocument();
    expect(within(library).queryByText('Blanmont Namur')).not.toBeInTheDocument();

    fireEvent.change(within(library).getByRole('searchbox', { name: 'Rechercher un parcours' }), { target: { value: 'zzz' } });
    expect(within(library).getByText('Aucun parcours ne correspond à « zzz ».')).toBeInTheDocument();
  });
});
