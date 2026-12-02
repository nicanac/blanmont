/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/members',
}));

import MembersTable from '@/app/admin/members/components/MembersTable';
import type { Member } from '@/app/types';

const members = [
  {
    id: 'm1',
    name: 'Christine Dumortier',
    firstName: 'Christine',
    lastName: 'Dumortier',
    email: 'christine.dumortier@example.be',
    phone: '0470 12 34 56',
    role: ['Member', 'Capitaine de Route'],
    preferredGroup: 'A',
    iceContactName: 'Jean-Baptiste Dumortier-Lambert',
    iceContactPhone: '0471 00 00 00',
    bio: 'Une très longue biographie qui doit pouvoir passer à la ligne sans élargir la table.',
  },
] as unknown as Member[];

function actionsCell(): HTMLElement {
  const row = screen.getByText('Dumortier').closest('tr')!;
  return row.querySelector('td[data-label="Actions"]') as HTMLElement;
}

describe('MembersTable layout at laptop widths (#269)', () => {
  it('keeps the eight columns, Groupe and Actions included', () => {
    render(<MembersTable initialMembers={members} />);
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Nom', 'Prénom', 'Email & Tél', 'Rôle(s)', 'Groupe', 'Cotisation', 'Sécurité ICE', 'Actions']);
  });

  it('renders the row actions (photo, edit, reset password, delete) in the last cell', () => {
    render(<MembersTable initialMembers={members} />);
    const cell = actionsCell();
    expect(cell).not.toBeNull();
    expect(within(cell).getByRole('link', { name: 'Modifier' }).getAttribute('href')).toBe('/admin/members/m1/edit');
    expect(within(cell).getByTitle('Réinitialiser mot de passe').getAttribute('href')).toBe(
      '/admin/members/m1/reset-password',
    );
    expect(within(cell).getAllByRole('link').length + within(cell).getAllByRole('button').length).toBe(4);
  });

  it('pins Actions to the right edge once the table is wide enough to scroll', () => {
    render(<MembersTable initialMembers={members} />);
    const th = screen.getByRole('columnheader', { name: 'Actions' });
    for (const el of [th, actionsCell()]) {
      expect(el.className).toContain('@min-[640px]:sticky');
      expect(el.className).toContain('@min-[640px]:right-0');
      // Opaque ground so scrolled cells never show through the pinned column.
      expect(el.className).toMatch(/\bbg-(white|paper-2)\b/);
    }
  });

  it('uses tight cell padding and lets text columns wrap instead of widening the table', () => {
    render(<MembersTable initialMembers={members} />);
    const row = screen.getByText('Dumortier').closest('tr')!;
    const cells = Array.from(row.querySelectorAll('td'));
    expect(cells).toHaveLength(8);
    for (const td of cells) expect(td.className).not.toContain('px-6');
    const [nom, prenom, contact, , , , ice] = cells;
    for (const td of [nom, prenom, contact, ice]) expect(td.className).not.toContain('whitespace-nowrap');
    expect(contact.className).toContain('wrap-anywhere');
    // The bio excerpt is gone from the directory: the row reads Nom, then the figures.
    expect(row.querySelector('p.line-clamp-2')).toBeNull();
    expect(screen.queryByText(/longue biographie/)).toBeNull();
  });

  it('displays the member group badge or an em dash when unset', () => {
    const withAndWithoutGroup = [
      ...members,
      {
        id: 'm2',
        name: 'Luc Bernard',
        firstName: 'Luc',
        lastName: 'Bernard',
        email: 'luc@example.be',
        role: ['Member'],
      } as unknown as Member,
    ];
    render(<MembersTable initialMembers={withAndWithoutGroup} />);
    const row1 = screen.getByText('Dumortier').closest('tr')!;
    const groupCell1 = row1.querySelector('td[data-label="Groupe"]') as HTMLElement;
    expect(groupCell1.textContent?.trim()).toBe('A');

    const row2 = screen.getByText('Bernard').closest('tr')!;
    const groupCell2 = row2.querySelector('td[data-label="Groupe"]') as HTMLElement;
    expect(groupCell2.textContent?.trim()).toBe('—');
  });

  it('shows the whole ICE contact as a plain two-line cell (name, then number) that wraps rather than clips', () => {
    render(<MembersTable initialMembers={members} />);
    const cell = screen.getByTitle("Afficher la fiche d'urgence ICE");
    const [name, phone] = Array.from(cell.children) as HTMLElement[];
    expect(name.textContent).toBe('Jean-Baptiste Dumortier-Lambert');
    expect(phone.textContent).toBe('0471 00 00 00');
    expect(cell.className).toContain('max-w-44');
    expect(cell.className).not.toContain('truncate');
    expect(name.className).not.toContain('whitespace-nowrap');
    // No amber box any more.
    expect(cell.className).not.toMatch(/bg-ambre|border-ambre/);
  });
});
