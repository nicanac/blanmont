/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const listMemberNamesAction = vi.fn();
vi.mock('@/app/admin/members/actions', () => ({ listMemberNamesAction: () => listMemberNamesAction() }));

import AdminCommandPalette from '@/app/admin/components/AdminCommandPalette';
import type { MyAdminAccess } from '@/app/constants/admin-sections';

const admin: MyAdminAccess = { isAdmin: true, isOwner: false, sections: [] };
const noMembers: MyAdminAccess = { isAdmin: false, isOwner: false, sections: ['blog'] };

const members = [
  { id: 'm1', name: 'Polet Marc' },
  { id: 'm2', name: 'Alain Chavée' },
];

const type = (value: string): void => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } });
};

describe('AdminCommandPalette member search', () => {
  beforeEach(() => {
    push.mockReset();
    listMemberNamesAction.mockReset().mockResolvedValue(members);
  });

  it('finds a member by the start of the name and opens the edit page', async () => {
    render(<AdminCommandPalette isOpen onClose={vi.fn()} access={admin} />);
    await waitFor(() => expect(listMemberNamesAction).toHaveBeenCalled());
    type('pol');
    fireEvent.click(await screen.findByText('Polet Marc'));
    expect(push).toHaveBeenCalledWith('/admin/members/m1/edit');
  });

  it('ignores accents in both directions', async () => {
    render(<AdminCommandPalette isOpen onClose={vi.fn()} access={admin} />);
    type('chavee');
    expect(await screen.findByText('Alain Chavée')).toBeTruthy();
    type('événements');
    expect(await screen.findByText('Événements & Sorties')).toBeTruthy();
  });

  it('does not load or show members without access to the members section', async () => {
    render(<AdminCommandPalette isOpen onClose={vi.fn()} access={noMembers} />);
    type('pol');
    expect(await screen.findByText(/Aucun résultat/)).toBeTruthy();
    expect(listMemberNamesAction).not.toHaveBeenCalled();
  });
});
