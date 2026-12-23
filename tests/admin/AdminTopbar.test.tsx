/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import AdminTopbar from '@/app/admin/components/AdminTopbar';
import type { MyAdminAccess } from '@/app/constants/admin-sections';

const ADMIN: MyAdminAccess = { isAdmin: true, isOwner: false, sections: [] };

// jsdom has no IntersectionObserver: the animated sidebar icon (motion) observes its own visibility.
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): [] {
        return [];
      }
    }
  );
});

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
const auth = vi.hoisted(() => ({ user: { name: 'Julie', role: 'Admin' as string | string[] } }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));

function renderTopbar(access: MyAdminAccess | null = ADMIN): ReturnType<typeof render> {
  return render(
    <AdminTopbar
      isSidebarCollapsed={false}
      onToggleSidebar={vi.fn()}
      onOpenMobileSidebar={vi.fn()}
      onOpenCommandPalette={vi.fn()}
      onOpenHelpModal={vi.fn()}
      access={access}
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
    for (const name of [/^Rechercher/, 'Nouveau', 'Guide et raccourcis d’administration']) {
      expect(screen.getByRole('button', { name }).className).toContain('min-h-11');
    }
    expect(screen.getByRole('link', { name: /Voir le site/ }).className).toContain('min-h-11');
  });
});

describe('AdminTopbar controls row', () => {
  it('gives every control the same 36px box from 640px', () => {
    nav.pathname = '/admin';
    renderTopbar();
    const controls = [
      screen.getByRole('button', { name: /^Rechercher/ }),
      screen.getByRole('button', { name: 'Nouveau' }),
      screen.getByRole('button', { name: 'Guide et raccourcis d’administration' }),
      screen.getByRole('button', { name: /Passer en mode/ }),
      screen.getByRole('link', { name: /Voir le site/ }),
    ];
    for (const control of controls) {
      expect(control.className).toMatch(/(^|\s)sm:(h|size)-9(\s|$)/);
      expect(control.className).toContain('sm:min-h-9');
    }
  });

  it('opens the public site in the same tab', () => {
    nav.pathname = '/admin';
    renderTopbar();
    const link = screen.getByRole('link', { name: /Voir le site/ });
    expect(link).toHaveAttribute('href', '/');
    expect(link).not.toHaveAttribute('target');
  });

  it('prints the main role, not the stored roles glued together', () => {
    nav.pathname = '/admin';
    auth.user = { name: 'Nicolas Bruyère', role: ['Admin', 'WebMaster', 'Member'] };
    renderTopbar();
    const role = screen.getByText('Administrateur');
    expect(role).toHaveAttribute('title', 'Administrateur, WebMaster, Membre');
    expect(screen.queryByText(/AdminWebMaster/i)).toBeNull();
    auth.user = { name: 'Julie', role: 'Admin' };
  });
});

describe('AdminTopbar « Nouveau » menu', () => {
  it('offers only the creations a delegated role may open', () => {
    nav.pathname = '/admin';
    renderTopbar({ isAdmin: false, isOwner: false, sections: ['events', 'traces'] });
    fireEvent.click(screen.getByRole('button', { name: 'Nouveau' }));
    expect(screen.getByRole('link', { name: /Nouvelle Sortie/ })).toHaveAttribute('href', '/admin/events/new');
    expect(screen.getByRole('link', { name: /Ajouter une Trace/ })).toHaveAttribute('href', '/admin/add-trace');
    expect(screen.queryByRole('link', { name: /Inscrire un Membre/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Rédiger un Article/ })).toBeNull();
  });

  it('hides the button for a role that may create nothing (treasurer)', () => {
    nav.pathname = '/admin';
    renderTopbar({ isAdmin: false, isOwner: false, sections: ['commandes', 'equipements'] });
    expect(screen.queryByRole('button', { name: 'Nouveau' })).toBeNull();
  });
});

describe('AdminTopbar keyboard', () => {
  it('closes « Nouveau » on Escape and gives the focus back to its button', () => {
    renderTopbar();
    const button = screen.getByRole('button', { name: 'Nouveau' });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('prints the search shortcut of the computer in use', () => {
    renderTopbar();
    expect(screen.getByTitle('Rechercher (Ctrl+K)')).toBeInTheDocument();
  });
});
