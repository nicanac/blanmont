/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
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

describe('Admin traces page', () => {
  it('offers exactly three blocks: import (GPX or link), the platform catalogue and a manual add', () => {
    const { container } = render(<AdminTracesPage />);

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
});