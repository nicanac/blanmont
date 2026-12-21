/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/members',
}));

import MembersTable from '@/app/admin/members/components/MembersTable';
import type { Member } from '@/app/types';

const members = [
  { id: 'm1', name: 'Adrien Delforge', firstName: 'Adrien', lastName: 'Delforge', email: 'adrien@example.be', role: ['Member'], preferredGroup: 'A' },
  { id: 'm2', name: 'Alain Chavée', email: 'alain@example.be', role: ['Member'], preferredGroup: 'VTT' },
] as unknown as Member[];

describe('MembersTable search bar (#233)', () => {
  it('has a real width on desktop instead of shrinking to an icon', () => {
    render(<MembersTable initialMembers={members} />);
    const bar = document.getElementById('members-search-bar');
    expect(bar).not.toBeNull();
    expect(bar!.className).toContain('lg:w-64');
    expect(bar!.className).toContain('lg:shrink-0');
    expect(bar!.className).not.toContain('flex-1');
  });

  it('widens on focus and stays wide while a query is typed', () => {
    render(<MembersTable initialMembers={members} />);
    const bar = document.getElementById('members-search-bar')!;
    expect(bar.className).toContain('lg:focus-within:w-96');
    expect(bar.getAttribute('data-expanded')).toBeNull();

    const input = screen.getByRole('textbox', { name: 'Rechercher par nom, rôle ou email' });
    fireEvent.change(input, { target: { value: 'Alain' } });
    expect(bar.getAttribute('data-expanded')).toBe('true');
    expect(bar.className).toContain('lg:data-expanded:w-96');
    expect(screen.queryByText('Delforge')).toBeNull();
    expect(screen.getAllByText('Chavée').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }));
    expect(bar.getAttribute('data-expanded')).toBeNull();
  });
});

describe('MembersTable Nom / Prénom columns', () => {
  it('shows the last name and the first name in two separate columns', () => {
    render(<MembersTable initialMembers={members} />);
    expect(screen.getByRole('columnheader', { name: 'Nom' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Prénom' })).toBeTruthy();
    // Stored parts, and parts derived from the display name for a member created before the split.
    expect(screen.getAllByText('Delforge').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Adrien').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Chavée').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Alain').length).toBeGreaterThan(0);
    expect(screen.queryByText('Adrien Delforge')).toBeNull();
  });

  it('finds a member typed as "Nom Prénom" as well as "Prénom Nom"', () => {
    render(<MembersTable initialMembers={members} />);
    const input = screen.getByRole('textbox', { name: 'Rechercher par nom, rôle ou email' });
    fireEvent.change(input, { target: { value: 'Chavée Alain' } });
    expect(screen.queryByText('Delforge')).toBeNull();
    expect(screen.getAllByText('Chavée').length).toBeGreaterThan(0);
    fireEvent.change(input, { target: { value: 'Alain Chavée' } });
    expect(screen.getAllByText('Chavée').length).toBeGreaterThan(0);
  });

  it('finds an accented name typed without accents, and the reverse', () => {
    const accented = [
      { id: 's1', name: 'Sébastien Baeyens', firstName: 'Sébastien', lastName: 'Baeyens', email: 'seb@example.be', role: ['Member'] },
      { id: 's2', name: 'Adrien Delforge', firstName: 'Adrien', lastName: 'Delforge', email: 'adrien@example.be', role: ['Member'] },
    ] as unknown as Member[];
    render(<MembersTable initialMembers={accented} />);
    const input = screen.getByRole('textbox', { name: 'Rechercher par nom, rôle ou email' });

    fireEvent.change(input, { target: { value: 'sebastien' } });
    expect(screen.getAllByText('Baeyens').length).toBeGreaterThan(0);
    expect(screen.queryByText('Delforge')).toBeNull();

    fireEvent.change(input, { target: { value: 'baeyens sebastien' } });
    expect(screen.getAllByText('Baeyens').length).toBeGreaterThan(0);

    fireEvent.change(input, { target: { value: 'ADRIÉN' } });
    expect(screen.getAllByText('Delforge').length).toBeGreaterThan(0);
    expect(screen.queryByText('Baeyens')).toBeNull();
  });

  it('finds a member by preferredGroup', () => {
    render(<MembersTable initialMembers={members} />);
    const input = screen.getByRole('textbox', { name: 'Rechercher par nom, rôle ou email' });
    fireEvent.change(input, { target: { value: 'VTT' } });
    expect(screen.queryByText('Delforge')).toBeNull();
    expect(screen.getAllByText('Chavée').length).toBeGreaterThan(0);
  });
});
