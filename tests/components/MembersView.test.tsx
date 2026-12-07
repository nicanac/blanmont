/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MembersView from '@/app/members/MembersView';
import { groupDirectory } from '@/app/features/members/lib/directory';
import type { Member } from '@/app/types';

vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _fill, unoptimized: _unoptimized, priority: _priority, ...props }: any) => (
    <img src={src} alt={alt} {...props} />
  ),
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

const m = (id: string, name: string, role: string[]): Member =>
  ({ id, name, role, bio: '', photoUrl: '' }) as Member;

const members = [
  m('1', 'Michel Reuliaux', ['Président', 'Capitaine de Route']),
  m('2', 'Laurent Vanbelle', ['Trésorier']),
  m('3', 'Olivier Lietard', ['Capitaine de Route']),
  m('4', 'Bruno Bergiers', ['Resp. Calendrier']),
];

describe('MembersView', () => {
  it('prints the three sections with their counts and each member once', () => {
    render(<MembersView directory={groupDirectory(members)} />);

    const bureau = screen.getByRole('region', { name: /le bureau/i });
    expect(within(bureau).getByRole('heading', { level: 2 })).toHaveTextContent('Le bureau, 2');
    expect(within(bureau).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Michel Reuliaux',
      'Laurent Vanbelle',
    ]);

    const captains = screen.getByRole('region', { name: /capitaines de route/i });
    expect(within(captains).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Olivier Lietard',
    ]);

    const posts = screen.getByRole('region', { name: /les responsables/i });
    expect(within(posts).getByRole('heading', { level: 3 })).toHaveTextContent('Bruno Bergiers');
    // The post holders are printed on the same contact sheet as the road captains.
    expect(within(posts).getByRole('list').className).toBe(within(captains).getByRole('list').className);

    // The président is a captain too, but printed only once.
    expect(screen.getAllByText('Michel Reuliaux')).toHaveLength(1);
  });

  it('ends with the way to ride with them', () => {
    render(<MembersView directory={groupDirectory(members)} />);
    expect(screen.getByRole('link', { name: /réserver une sortie d’essai/i })).toHaveAttribute('href', '/rejoindre');
    expect(screen.getByRole('link', { name: /écrire au comité/i })).toHaveAttribute('href', '/contact');
  });

  it('skips an empty section and says so when nobody holds a role', () => {
    const { unmount } = render(
      <MembersView directory={groupDirectory([m('3', 'Olivier Lietard', ['Capitaine de Route'])])} />
    );
    expect(screen.queryByRole('region', { name: /le bureau/i })).not.toBeInTheDocument();
    unmount();

    render(<MembersView directory={groupDirectory([m('9', 'X', ['Member'])])} />);
    expect(screen.getByText('Aucun membre encadrant pour l’instant')).toBeInTheDocument();
  });
});
