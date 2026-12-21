/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminEquipementsPage from '@/app/admin/equipements/page';
import type { Equipment } from '@/app/types/equipment';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentPropsWithoutRef<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/app/admin/components/tours/adminTours', () => ({
  useAdminTours: () => ({ startEquipementsTour: vi.fn() }),
}));

function item(id: string, name: string, description: string): Equipment {
  return {
    id,
    name,
    category: 'Maillot',
    description,
    price: 65,
    sizes: ['M'],
    stock: { M: 3 },
    imageUrl: '',
    isAvailable: true,
  };
}

const EQUIPMENT: Equipment[] = [
  item('e1', 'Maillot été', 'Léger, coupe près du corps'),
  item('e2', 'Cuissard long', 'Pour la saison froide'),
];

describe('Admin équipements search', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(EQUIPMENT),
    } as Response);
  });

  it('finds accented names and descriptions typed without accents, and the reverse', async () => {
    render(<AdminEquipementsPage />);
    await waitFor(() => expect(screen.getAllByText('Cuissard long').length).toBeGreaterThan(0));
    const search = screen.getByLabelText('Rechercher un équipement');

    // Name « Maillot été ».
    fireEvent.change(search, { target: { value: 'ete' } });
    expect(screen.getAllByText('Maillot été').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Cuissard long')).toHaveLength(0);

    // Description « Léger ».
    fireEvent.change(search, { target: { value: 'leger' } });
    expect(screen.getAllByText('Maillot été').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Cuissard long')).toHaveLength(0);

    // Accented query against the unaccented name.
    fireEvent.change(search, { target: { value: 'CUISSÁRD' } });
    expect(screen.getAllByText('Cuissard long').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Maillot été')).toHaveLength(0);
  });
});
