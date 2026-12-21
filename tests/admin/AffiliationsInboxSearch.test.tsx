/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AffiliationsInbox from '@/app/admin/affiliations/components/AffiliationsInbox';
import type { AffiliationRequest } from '@/app/types/affiliation';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentPropsWithoutRef<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function request(id: string, firstName: string, lastName: string, city: string, family: AffiliationRequest['family'] = []): AffiliationRequest {
  return {
    id,
    season: 2026,
    status: 'new',
    applicant: { firstName, lastName, email: `${id}@example.be`, city },
    family,
    jerseys: 0,
    quote: { tariff: 'single', lines: [], total: 5000 },
    createdAt: '2026-11-29T09:15:00.000Z',
  };
}

const REQUESTS: AffiliationRequest[] = [
  request('seb', 'Sébastien', 'Baeyens', 'Court-Saint-Étienne'),
  request('adr', 'Adrien', 'Delforge', 'Blanmont', [{ firstName: 'Zoë', lastName: 'Delforge' }]),
];

describe('AffiliationsInbox search', () => {
  it('finds an accented applicant, city or family member typed without accents, and the reverse', () => {
    render(<AffiliationsInbox initialRequests={REQUESTS} season={2026} open />);
    const search = screen.getByPlaceholderText(/Nom, e-mail ou commune/i);

    // Applicant name.
    fireEvent.change(search, { target: { value: 'sebastien' } });
    expect(screen.getByText(/Baeyens/)).toBeInTheDocument();
    expect(screen.queryByText(/Delforge/)).not.toBeInTheDocument();

    // City: « Court-Saint-Étienne ».
    fireEvent.change(search, { target: { value: 'saint-etienne' } });
    expect(screen.getByText(/Baeyens/)).toBeInTheDocument();
    expect(screen.queryByText(/Delforge/)).not.toBeInTheDocument();

    // Family member « Zoë », typed without the diaeresis; the applicant row is the one shown.
    fireEvent.change(search, { target: { value: 'zoe' } });
    expect(screen.getByText(/Delforge/)).toBeInTheDocument();
    expect(screen.queryByText(/Baeyens/)).not.toBeInTheDocument();

    // Accented, upper-case query against an unaccented name.
    fireEvent.change(search, { target: { value: 'ADRIÉN' } });
    expect(screen.getByText(/Delforge/)).toBeInTheDocument();
    expect(screen.queryByText(/Baeyens/)).not.toBeInTheDocument();
  });
});
