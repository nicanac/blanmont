/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminLayout from '@/app/admin/layout';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/retours' }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Julie' } }),
}));
vi.mock('@/app/admin/components/useMyAdminAccess', () => ({
  useMyAdminAccess: () => ({ all: true }),
}));
vi.mock('@/app/constants/admin-sections', () => ({ canOpenAdminPath: () => true }));
vi.mock('@/app/admin/components/AdminGuard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/app/admin/components/AdminTopbar', () => ({
  default: ({
    isSidebarCollapsed,
    onToggleSidebar,
  }: {
    isSidebarCollapsed: boolean;
    onToggleSidebar: () => void;
  }) => (
    <button
      type="button"
      data-testid="topbar-toggle"
      data-collapsed={String(isSidebarCollapsed)}
      onClick={onToggleSidebar}
    />
  ),
}));
vi.mock('@/app/admin/components/AdminHelpModal', () => ({ default: () => null }));
vi.mock('@/app/admin/components/AdminCommandPalette', () => ({ default: () => null }));

// jsdom has no Web Animations API: Animate UI animates the collapse and the hover highlight with element.animate.
beforeEach(() => {
  Element.prototype.animate = vi.fn(() => ({
    finished: Promise.resolve(),
    cancel: () => {},
  })) as never;
});

const sidebar = (): HTMLElement => document.querySelector('[data-slot="sidebar"]') as HTMLElement;

describe('Admin sidebar (Animate UI)', () => {
  beforeEach(() => localStorage.clear());

  it('starts collapsed to icons and expands from the topbar button, remembering the choice', () => {
    render(<AdminLayout>page</AdminLayout>);
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed');
    expect(sidebar()).toHaveAttribute('data-collapsible', 'icon');

    fireEvent.click(screen.getByTestId('topbar-toggle'));
    expect(sidebar()).toHaveAttribute('data-state', 'expanded');
    expect(screen.getByTestId('topbar-toggle')).toHaveAttribute('data-collapsed', 'false');
    expect(localStorage.getItem('cc_admin_sidebar_collapsed')).toBe('false');
  });

  it('toggles with the rail and with Ctrl+B', () => {
    render(<AdminLayout>page</AdminLayout>);
    fireEvent.click(screen.getByRole('button', { name: 'Déplier la barre latérale' }));
    expect(sidebar()).toHaveAttribute('data-state', 'expanded');

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed');
    expect(localStorage.getItem('cc_admin_sidebar_collapsed')).toBe('true');
  });

  it('stays open when the user pinned it open', async () => {
    localStorage.setItem('cc_admin_sidebar_collapsed', 'false');
    render(<AdminLayout>page</AdminLayout>);
    await vi.waitFor(() => expect(sidebar()).toHaveAttribute('data-state', 'expanded'));
  });

  it('marks the current section and keeps every group label', () => {
    render(<AdminLayout>page</AdminLayout>);
    const current = screen.getByRole('link', { name: /Retours visuels/ });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveAttribute('data-active');
    expect(screen.getByText('Vue d’ensemble'.replace('’', "'"))).toBeInTheDocument();
  });

  describe('groups folded under their title', () => {
    const expand = (): void => {
      fireEvent.click(screen.getByTestId('topbar-toggle'));
    };
    const title = (name: string): HTMLElement => screen.getByRole('button', { name });

    it('unfolds only the group of the current page by default', () => {
      render(<AdminLayout>page</AdminLayout>);
      expand();
      expect(title("Vue d'ensemble")).toHaveAttribute('aria-expanded', 'true');
      expect(title('Rituels & Sorties')).toHaveAttribute('aria-expanded', 'false');
    });

    it('folds a group from its title and remembers every group', () => {
      render(<AdminLayout>page</AdminLayout>);
      expand();
      fireEvent.click(title("Vue d'ensemble"));
      expect(title("Vue d'ensemble")).toHaveAttribute('aria-expanded', 'false');
      // The folded group still holds the current page: a dot on its title says so.
      expect(screen.getByTestId('group-active-dot')).toBeInTheDocument();
      // Folded entries leave the tab order (the panel is inert while it closes, then hidden).
      expect(
        screen
          .getByRole('link', { name: /Statistiques/, hidden: true })
          .closest('[inert], [hidden]')
      ).not.toBeNull();

      fireEvent.click(title('Rituels & Sorties'));
      expect(title('Rituels & Sorties')).toHaveAttribute('aria-expanded', 'true');
      const stored = JSON.parse(localStorage.getItem('cc_admin_nav_groups') ?? '{}');
      expect(stored["Vue d'ensemble"]).toBe(false);
      expect(stored['Rituels & Sorties']).toBe(true);
    });

    it('restores the stored folds', async () => {
      localStorage.setItem(
        'cc_admin_nav_groups',
        JSON.stringify({ "Vue d'ensemble": true, 'Rituels & Sorties': true })
      );
      render(<AdminLayout>page</AdminLayout>);
      expand();
      await vi.waitFor(() =>
        expect(title('Rituels & Sorties')).toHaveAttribute('aria-expanded', 'true')
      );
    });

    it('shows every group open and disables the titles on the icon rail', () => {
      render(<AdminLayout>page</AdminLayout>);
      for (const label of document.querySelectorAll('[data-sidebar="group-label"]')) {
        expect(label).toHaveAttribute('aria-expanded', 'true');
        expect(label).toBeDisabled();
      }
      // The entries of a group folded in the expanded view stay reachable as icons.
      // (jsdom runs no motion frames: check the panel is neither hidden nor inert.)
      const link = screen.getByRole('link', { name: /Sondages week-end/ });
      expect(link.closest('[hidden]')).toBeNull();
      expect(link.closest('[inert]')).toBeNull();
    });
  });
});
