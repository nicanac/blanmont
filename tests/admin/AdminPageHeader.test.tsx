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
