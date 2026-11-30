/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('AdminPageHeader cartouche', () => {
  it('prints « Feuille » once in the margin when a sheet name is passed', () => {
    render(<AdminPageHeader sheet="Quartier Général" title="Tableau de bord" />);
    expect(screen.getByText('Feuille · Quartier Général')).toBeInTheDocument();
    expect(screen.queryByText(/Feuille · Feuille/)).not.toBeInTheDocument();
  });

  it('falls back to the badge label for the sheet name, without a second « Feuille »', () => {
    render(
      <AdminPageHeader
        title="Accès & Rôles"
        badge={{ icon: ShieldCheckIcon, label: 'Configuration' }}
      />
    );
    expect(screen.getByText('Feuille · Configuration')).toBeInTheDocument();
    expect(screen.queryByText(/Feuille · Feuille/)).not.toBeInTheDocument();
  });

  it('keeps the badge chip out of the h1 so the heading is the title alone', () => {
    render(
      <AdminPageHeader
        title="Accès & Rôles"
        badge={{ icon: ShieldCheckIcon, label: 'Configuration' }}
      />
    );
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/^Accès & Rôles$/);
    // The chip is still rendered, next to the heading.
    expect(screen.getAllByText('Configuration').length).toBeGreaterThan(0);
  });
});

describe('AdminPageHeader compact variant (new / edit / detail pages)', () => {
  it('renders a back link, one h1 and no cartouche map band or eyebrow', () => {
    const { container } = render(
      <AdminPageHeader
        variant="compact"
        backHref="/admin/blog"
        backLabel="Articles"
        title="Nouvel article"
        description="Rédigez un article."
      />
    );
    expect(screen.getByRole('link', { name: /Articles/ })).toHaveAttribute('href', '/admin/blog');
    expect(screen.getByRole('heading', { level: 1, name: 'Nouvel article' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    // The cartouche margin (« Feuille · … ») only exists on index pages.
    expect(screen.queryByText(/^Feuille/)).not.toBeInTheDocument();
    expect(container.querySelector('.neatline')).toBeNull();
  });

  it('renders actions through the shared Button variants and keeps handlers', () => {
    const onClick = vi.fn();
    render(
      <AdminPageHeader
        variant="compact"
        backHref="/admin/events"
        title="Modifier l’événement"
        actions={[
          { label: 'Aide', onClick, variant: 'secondary' },
          { label: 'Enregistrer', href: '/admin/events', variant: 'primary' },
        ]}
      />
    );
    const secondary = screen.getByRole('button', { name: 'Aide' });
    secondary.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(secondary.className).toContain('border-line');
    expect(secondary.className).not.toContain('font-mono');
    const primary = screen.getByRole('link', { name: 'Enregistrer' });
    expect(primary.className).toContain('bg-brand');
  });

  it('keeps the status chip out of the h1', () => {
    render(
      <AdminPageHeader
        variant="compact"
        backHref="/admin/sondages"
        title="Sortie du samedi"
        badge={{ icon: ShieldCheckIcon, label: 'Actif' }}
      />
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Sortie du samedi$/);
    expect(screen.getByText('Actif')).toBeInTheDocument();
  });
});
