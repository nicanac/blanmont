/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import AdminTopbar from '@/app/admin/components/AdminTopbar';

const nav = vi.hoisted(() => ({ pathname: '/admin/blog/post_1/edit' }));

vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', resolvedTheme: 'light', setTheme: vi.fn(), toggleTheme: vi.fn(), isMounted: true }),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Julie', role: 'Admin' } }) }));

function renderTopbar(): ReturnType<typeof render> {
  return render(
    <AdminTopbar
      isSidebarCollapsed={false}
      onToggleSidebar={vi.fn()}
      onOpenMobileSidebar={vi.fn()}
      onOpenCommandPalette={vi.fn()}
      onOpenHelpModal={vi.fn()}
    />
  );
}

describe('AdminTopbar breadcrumb', () => {
  it('prints the sidebar label of the section and a leaf crumb on an edit page', () => {
    nav.pathname = '/admin/blog/post_1/edit';
    renderTopbar();
    const trail = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    expect(within(trail).getByRole('link', { name: 'Articles & Blog' })).toHaveAttribute('href', '/admin/blog');
    expect(within(trail).getByText('Modifier')).toHaveAttribute('aria-current', 'page');
    expect(trail).not.toHaveTextContent('Navigation');
  });

  it('shows a back link to the parent on phones for a deeper page', () => {
    nav.pathname = '/admin/blog/post_1/edit';
    renderTopbar();
    expect(screen.getByRole('link', { name: 'Retour : Articles & Blog' })).toHaveAttribute('href', '/admin/blog');
  });

  it('has no back link on a list page', () => {
    nav.pathname = '/admin/logs';
    renderTopbar();
    expect(screen.queryByRole('link', { name: /^Retour/ })).toBeNull();
    expect(screen.getAllByText("Journal d'Activité").length).toBeGreaterThan(0);
  });

  it('gives the topbar controls a 44px target below 640px', () => {
    nav.pathname = '/admin';
    renderTopbar();
    for (const name of ['Rechercher', 'Nouveau', 'Guide et raccourcis d’administration']) {
      expect(screen.getByRole('button', { name }).className).toContain('min-h-11');
    }
    expect(screen.getByRole('link', { name: /Voir le site/ }).className).toContain('min-h-11');
  });
});
