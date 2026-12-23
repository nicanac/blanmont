/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/members',
}));

import MembersTable from '@/app/admin/members/components/MembersTable';
import type { Member } from '@/app/types';
import { pick } from '@/tests/utils/select';

// The fixtures are paid for 2026: read them in 2026, whatever the day the suite runs.
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T10:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const members = [
  {
    id: 'm1', name: 'Adrien Delforge', firstName: 'Adrien', lastName: 'Delforge', email: 'adrien@example.be',
    role: ['Member'], cotisation2026Status: 'pending',
  },
  {
    id: 'm2', name: 'Zoé Baeyens', firstName: 'Zoé', lastName: 'Baeyens', email: 'zoe@example.be',
    role: ['Président'], cotisation2026Status: 'paid', iceContactPhone: '+32 470 00 00 00', iceContactName: 'Marc',
  },
  {
    id: 'm3', name: 'Émile Antoine', firstName: 'Émile', lastName: 'Antoine', email: '',
    role: ['Capitaine de route'], cotisation2026Status: 'exempt',
  },
] as unknown as Member[];

/** Last names of the body rows, top to bottom. */
function lastNames(): string[] {
  const [, ...rows] = screen.getAllByRole('row');
  return rows.map((row) => within(row).getAllByRole('cell')[0].querySelector('p')?.textContent ?? '');
}

function header(name: string): HTMLElement {
  return screen.getByRole('columnheader', { name });
}

describe('MembersTable column sort', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/admin/members');
  });

  it('shows the directory order (Nom ascending) on the Nom header only', () => {
    render(<MembersTable initialMembers={members} />);
    expect(header('Nom').getAttribute('aria-sort')).toBe('ascending');
    expect(header('Prénom').hasAttribute('aria-sort')).toBe(false);
    expect(header('Actions').querySelector('button')).toBeNull();
    expect(lastNames()).toEqual(['Antoine', 'Baeyens', 'Delforge']);
  });

  it('sorts on a header click, toggles on the next one and writes the order in the URL', () => {
    render(<MembersTable initialMembers={members} />);
    const prenom = within(header('Prénom')).getByRole('button', { name: 'Prénom' });

    fireEvent.click(prenom);
    expect(header('Prénom').getAttribute('aria-sort')).toBe('ascending');
    expect(header('Nom').hasAttribute('aria-sort')).toBe(false);
    expect(lastNames()).toEqual(['Delforge', 'Antoine', 'Baeyens']);
    expect(window.location.search).toBe('?tri=prenom&ordre=asc');
    expect(screen.getByRole('status').textContent).toBe('Trié par Prénom, ordre croissant, 3 lignes');

    fireEvent.click(prenom);
    expect(header('Prénom').getAttribute('aria-sort')).toBe('descending');
    expect(lastNames()).toEqual(['Baeyens', 'Antoine', 'Delforge']);
    expect(window.location.search).toBe('?tri=prenom&ordre=desc');
  });

  it('orders roles by importance and cotisation by status', () => {
    render(<MembersTable initialMembers={members} />);
    fireEvent.click(within(header('Rôle(s)')).getByRole('button'));
    expect(lastNames()).toEqual(['Baeyens', 'Antoine', 'Delforge']);
    fireEvent.click(within(header('Cotisation')).getByRole('button'));
    expect(lastNames()).toEqual(['Baeyens', 'Antoine', 'Delforge']);
    fireEvent.click(within(header('Cotisation')).getByRole('button'));
    expect(lastNames()).toEqual(['Delforge', 'Antoine', 'Baeyens']);
  });

  it('keeps members without an email last, whatever the direction', () => {
    render(<MembersTable initialMembers={members} />);
    const email = within(header('Email & Tél')).getByRole('button');
    fireEvent.click(email);
    expect(lastNames()).toEqual(['Delforge', 'Baeyens', 'Antoine']);
    fireEvent.click(email);
    expect(lastNames()).toEqual(['Baeyens', 'Delforge', 'Antoine']);
  });

  it('opens on the order a shared link carries', () => {
    window.history.replaceState(null, '', '/admin/members?tri=ice&ordre=asc');
    render(<MembersTable initialMembers={members} />);
    expect(header('Sécurité ICE').getAttribute('aria-sort')).toBe('ascending');
    expect(lastNames()[0]).toBe('Baeyens');
  });

  it('removes the parameters when the order goes back to the default', () => {
    window.history.replaceState(null, '', '/admin/members?tri=nom&ordre=desc&x=1');
    render(<MembersTable initialMembers={members} />);
    expect(header('Nom').getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(within(header('Nom')).getByRole('button'));
    expect(window.location.search).toBe('?x=1');
  });

  it('offers the same sort on phones through a column picker and a direction toggle', () => {
    render(<MembersTable initialMembers={members} />);
    pick(screen.getByLabelText('Trier par'), 'cotisation');
    expect(header('Cotisation').getAttribute('aria-sort')).toBe('ascending');
    expect(screen.getByRole('button', { name: 'Croissant' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Décroissant' }));
    expect(header('Cotisation').getAttribute('aria-sort')).toBe('descending');
    expect(lastNames()[0]).toBe('Delforge');
  });
});
