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
  it('offers exactly two blocks: one import (GPX or link) and the platform catalogue', () => {
    const { container } = render(<AdminTracesPage />);

    const grid = container.querySelector('#traces-action-grid') as HTMLElement;
    const cards = grid.querySelectorAll('a');
    expect(cards).toHaveLength(2);

    const imports = screen.getByRole('link', { name: /Importer un parcours/i });
    expect(imports.getAttribute('href')).toBe('/import/garmin');
    expect(imports.textContent).toMatch(/GPX/);
    expect(imports.textContent).toMatch(/Strava/);
    expect(imports.textContent).toMatch(/Komoot/);
    expect(imports.textContent).toMatch(/Garmin/);

    const platform = screen.getByRole('link', { name: /Prendre depuis la plateforme/i });
    expect(platform.getAttribute('href')).toBe('/traces');
  });
});
