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
vi.mock('@/app/lib/firebase/traces', async (importOriginal) => ({
  // The real catalogue projection: the library rows take their route drawing from it.
  toCatalogueItem: (await importOriginal<typeof import('@/app/lib/firebase/traces')>()).toCatalogueItem,
  getTraces: vi.fn(async () => [
    { id: 't2', name: 'Blanmont Namur', start: 'Blanmont', end: 'Namur', distance: 87, elevation: 508, surfaceType: 'route', status: 'Done' },
    { id: 't1', name: 'Boucle d’Écaussinnes', start: 'Blanmont', end: 'Blanmont', distance: 0, surface: 'Gravel', status: 'To rate' },
  ]),
}));

describe('Admin traces page', () => {
  it('keeps the three tools in the command bar: the platform catalogue, the route planner and one « Ajouter une trace » (link, GPX file or by hand)', async () => {
    const { container } = render(await AdminTracesPage());

    // The tools are header actions now (no tool cards), still grouped for the guided tour.
    const tools = container.querySelector('#traces-action-grid') as HTMLElement;
    expect(container.querySelector('header')?.contains(tools)).toBe(true);
    expect(tools.querySelectorAll('a')).toHaveLength(3);

    const add = screen.getByRole('link', { name: /Ajouter une trace/i });
    expect(add.getAttribute('href')).toBe('/admin/add-trace');
    expect(tools.contains(add)).toBe(true);
    expect(screen.getAllByRole('link', { name: /Ajouter une trace/i })).toHaveLength(1);

    // The old « Importer un parcours » button is folded into « Ajouter une trace ».
    expect(screen.queryByRole('link', { name: /Importer un parcours/i })).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/admin/traces/import"]')).toBeNull();

    const planner = screen.getByRole('link', { name: /Planificateur/i });
    expect(planner.getAttribute('href')).toBe('/admin/traces/planificateur');
    expect(tools.contains(planner)).toBe(true);

    const catalogue = screen.getByRole('link', { name: /^Catalogue$/i });
    expect(catalogue.getAttribute('href')).toBe('/traces');

    // The « Comment fonctionnent les traces » explainer is gone; the tour's last step points at the ride linker.
    expect(screen.queryByText(/Comment fonctionnent les traces/i)).not.toBeInTheDocument();
    expect(container.querySelector('#traces-info-section')).toBeInTheDocument();
  });

  it('prints the catalogue figures in the command bar', async () => {
    render(await AdminTracesPage());
    expect(screen.getByText('2 parcours')).toBeInTheDocument();
    expect(screen.getByText('1 validé')).toBeInTheDocument();
    expect(screen.getByText('1 fiche')).toBeInTheDocument();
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
