/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('@/app/components/auth/AuthShell', async (importOriginal) => importOriginal());

import { AuthShell } from '@/app/components/auth/AuthShell';
import NotFound from '@/app/not-found';

// Pages that already are a full-bleed map mark themselves; the footer's « Place de Blanmont » map
// band hides under them through a body:has() rule (#329).
describe('footer map band under full-map pages (#329)', () => {
  it('marks the auth shell as a full-map page', () => {
    const { container } = render(<AuthShell>x</AuthShell>);
    expect(container.querySelector('main[data-full-map]')).not.toBeNull();
  });

  it('marks the 404 page as a full-map page', () => {
    const { container } = render(<NotFound />);
    expect(container.querySelector('main[data-full-map]')).not.toBeNull();
  });

  it('hides the footer map band when a full-map page is on screen', () => {
    const src = readFileSync('app/components/layout/Footer.tsx', 'utf8');
    expect(src).toContain('data-footer-map');
    expect(src).toContain('[body:has([data-full-map])_&]:hidden');
  });
});
