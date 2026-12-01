/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TracesLibraryTable from '@/app/admin/traces/components/TracesLibraryTable';
import type { TraceLibraryRow } from '@/app/admin/traces/components/trace-library';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const pad = (n: number): string => String(n).padStart(2, '0');
const row = (n: number): TraceLibraryRow => ({
  id: `t${n}`,
  name: `Trace ${pad(n)}`,
  route: 'Blanmont → Blanmont',
  distanceKm: 200 - n,
  elevationM: 500,
  terrain: 'Route',
  status: 'done',
});
const rows = Array.from({ length: 25 }, (_, i) => row(i + 1));

/** Trace names of the body rows, top to bottom. */
function names(): string[] {
  const library = screen.getByRole('region', { name: 'Bibliothèque des traces' });
  return within(library)
    .getAllByRole('row')
    .slice(1)
    .map((r) => r.querySelector('p')?.textContent ?? '');
}

const pages = (): HTMLElement => screen.getByRole('navigation', { name: 'Pages de la bibliothèque' });
const sizeSelect = (): HTMLElement => screen.getByRole('combobox', { name: 'Par page' });

beforeEach(() => {
  window.history.replaceState(null, '', '/admin/traces');
});

describe('Trace library paging', () => {
  it('opens on the first 10 traces with three page links', () => {
    render(<TracesLibraryTable rows={rows} />);
    expect(names()).toEqual(rows.slice(0, 10).map((r) => r.name));
    expect(screen.getByText('1–10 sur 25')).toBeInTheDocument();
    expect(within(pages()).getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(within(pages()).getByRole('button', { name: 'Page 3' })).not.toHaveAttribute('aria-current');
    expect(within(pages()).getByRole('button', { name: 'Page précédente' })).toHaveAttribute('aria-disabled', 'true');
    expect((sizeSelect() as HTMLSelectElement).value).toBe('10');
    expect(within(sizeSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual(['10', '20', '50', 'Tout']);
  });

  it('moves page by page, writes the page in the URL and announces it', () => {
    render(<TracesLibraryTable rows={rows} />);
    fireEvent.click(within(pages()).getByRole('button', { name: 'Page suivante' }));
    expect(names()).toEqual(rows.slice(10, 20).map((r) => r.name));
    expect(window.location.search).toBe('?page=2');
    expect(screen.getByText('11–20 sur 25')).toBeInTheDocument();
    expect(screen.getByText('Page 2 sur 3, lignes 11 à 20 sur 25')).toBeInTheDocument();

    fireEvent.click(within(pages()).getByRole('button', { name: 'Page 3' }));
    expect(names()).toEqual(rows.slice(20).map((r) => r.name));
    const next = within(pages()).getByRole('button', { name: 'Page suivante' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(window.location.search).toBe('?page=3');
  });

  it('shows every trace for « Tout » and drops the page links', () => {
    render(<TracesLibraryTable rows={rows} />);
    fireEvent.change(sizeSelect(), { target: { value: 'all' } });
    expect(names()).toHaveLength(25);
    expect(window.location.search).toBe('?lignes=tout');
    expect(screen.queryByRole('navigation', { name: 'Pages de la bibliothèque' })).not.toBeInTheDocument();
    expect(screen.getByText('1–25 sur 25')).toBeInTheDocument();
  });

  it('keeps the first row on screen when the size grows', () => {
    window.history.replaceState(null, '', '/admin/traces?page=3');
    render(<TracesLibraryTable rows={rows} />);
    expect(names()[0]).toBe('Trace 21');
    fireEvent.change(sizeSelect(), { target: { value: '20' } });
    expect(window.location.search).toBe('?page=2&lignes=20');
    expect(names()).toEqual(rows.slice(20).map((r) => r.name));
  });

  it('comes back on the page the URL holds (back from the editor)', () => {
    window.history.replaceState(null, '', '/admin/traces?page=2&lignes=20');
    render(<TracesLibraryTable rows={rows} />);
    expect(names()).toEqual(rows.slice(20).map((r) => r.name));
    expect(screen.getByText('21–25 sur 25')).toBeInTheDocument();
  });

  it('goes back to page 1 on a new search or a new order', () => {
    render(<TracesLibraryTable rows={rows} />);
    fireEvent.click(within(pages()).getByRole('button', { name: 'Page 2' }));
    expect(window.location.search).toBe('?page=2');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher un parcours' }), { target: { value: 'trace' } });
    expect(window.location.search).toBe('');
    expect(names()[0]).toBe('Trace 01');

    fireEvent.click(within(pages()).getByRole('button', { name: 'Page 2' }));
    fireEvent.click(within(screen.getByRole('columnheader', { name: 'Distance' })).getByRole('button'));
    expect(window.location.search).toBe('?tri=distance&ordre=asc');
    // Shortest first: Trace 25 is 175 km.
    expect(names()[0]).toBe('Trace 25');
  });

  it('draws no footer while the list fits on one page of 10', () => {
    render(<TracesLibraryTable rows={rows.slice(0, 10)} />);
    expect(screen.queryByRole('combobox', { name: 'Par page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
