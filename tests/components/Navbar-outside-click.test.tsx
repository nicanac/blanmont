/**
 * @vitest-environment jsdom
 */
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Navbar from '@/app/components/layout/Navbar';

vi.mock('next/navigation', () => ({ usePathname: () => '/profile' }));
vi.mock('@/app/components/layout/ThemeToggle', () => ({ default: () => null }));
vi.mock('@/app/components/shop/HeaderCart', () => ({ default: () => null }));
vi.mock('@/app/components/pwa/InstallAppButton', () => ({ default: () => null }));
vi.mock('@/app/components/app-dashboard/CustomizeDashboardLink', () => ({ default: () => null }));
vi.mock('@/app/admin/acces/actions', () => ({ getMyAdminAccessAction: vi.fn() }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Nicolas Bruyere', role: ['Member'] },
    logout: vi.fn(),
    isAuthenticated: true,
    isAdmin: true,
  }),
}));

function clickOutside(target: Element): void {
  fireEvent.pointerDown(target);
  fireEvent.pointerUp(target);
}

describe('Navbar outside click dismissal (#446)', () => {
  beforeEach(() => {
    // jsdom matches Headless UI isMobile() as false, using pointerdown + pointerup.
    vi.clearAllMocks();
  });

  it('closes "Mon compte" when clicking page content inside the shared #app-root wrapper', async () => {
    render(
      <div id="app-root">
        <Navbar />
        <main id="contenu">
          <p>Page content</p>
        </main>
      </div>
    );

    const accountButton = screen.getAllByText('Mon compte')[0].closest('button')!;
    fireEvent.click(accountButton);
    expect(await screen.findByText('Connecté en tant que')).toBeInTheDocument();

    clickOutside(screen.getByText('Page content'));

    await waitFor(() => {
      expect(screen.queryByText('Connecté en tant que')).toBeNull();
    });
  });

  it('closes "Le Club" when clicking page content inside the shared #app-root wrapper', async () => {
    render(
      <div id="app-root">
        <Navbar />
        <main id="contenu">
          <p>Page content</p>
        </main>
      </div>
    );

    const clubButton = screen.getByRole('button', { name: /Le Club/i });
    fireEvent.click(clubButton);
    expect(await screen.findByText('Découvrir le club')).toBeInTheDocument();

    clickOutside(screen.getByText('Page content'));

    await waitFor(() => {
      expect(screen.queryByText('Découvrir le club')).toBeNull();
    });
  });

  it('wraps Navbar and main inside a single #app-root container in app/layout.tsx', () => {
    const layoutSource = fs.readFileSync(path.join(process.cwd(), 'app/layout.tsx'), 'utf8');
    const rootStart = layoutSource.indexOf('<div id="app-root"');
    const navbarPos = layoutSource.indexOf('<Navbar />', rootStart);
    const mainPos = layoutSource.indexOf('<main id="contenu"', navbarPos);
    const footerPos = layoutSource.indexOf('<ConditionalFooter>', mainPos);
    const rootEnd = layoutSource.indexOf('</div>', footerPos);

    expect(rootStart).toBeGreaterThan(-1);
    expect(navbarPos).toBeGreaterThan(rootStart);
    expect(mainPos).toBeGreaterThan(navbarPos);
    expect(footerPos).toBeGreaterThan(mainPos);
    expect(rootEnd).toBeGreaterThan(footerPos);
  });
});
