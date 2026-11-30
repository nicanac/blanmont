/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import CoverGroups from '@/app/components/home/CoverGroups';

const rows = (): HTMLElement[] =>
  within(screen.getByRole('list')).getAllByRole('listitem') as HTMLElement[];

describe('CoverGroups (app/components/home/CoverGroups.tsx)', () => {
  it('prints the riders announced in each group when a poll is open', () => {
    render(<CoverGroups traces={[]} counts={{ A: 4, B: 1, BC: 0, C: 0, VTT: 2 }} />);

    const [first, second, third, , fifth] = rows();
    expect(within(first).getByText('4').closest('span')?.textContent).toMatch(/4\s+annoncés/);
    expect(second.textContent).toMatch(/1\s+annoncé(?!s)/);
    expect(third.textContent).toMatch(/0\s+annoncé(?!s)/);
    expect(fifth.textContent).toMatch(/2\s+annoncés/);
  });

  it('prints no count without an open poll', () => {
    render(<CoverGroups traces={[]} />);
    expect(screen.queryByText(/annoncé/)).toBeNull();
  });

  it('puts the GPX link in the row of the group its trace is named after', () => {
    render(
      <CoverGroups
        traces={[
          { index: 0, href: '/api/trace/evt-1', title: 'A' },
          { index: 1, href: '/api/trace/evt-1?t=1', title: 'B · 85 km' },
        ]}
        counts={{ A: 4 }}
      />
    );

    const [first, second, third] = rows();
    const a = within(first).getByRole('link', { name: 'Télécharger la trace GPX · A' });
    expect(a.getAttribute('href')).toBe('/api/trace/evt-1');
    expect(a.textContent?.trim()).toBe('GPX');
    const b = within(second).getByRole('link', { name: 'Télécharger la trace GPX · B · 85 km' });
    expect(b.getAttribute('href')).toBe('/api/trace/evt-1?t=1');
    expect(within(third).queryByRole('link')).toBeNull();
  });

  it('leaves traces named by distance, or unnamed, out of the group rows', () => {
    render(
      <CoverGroups
        traces={[
          { index: 0, href: '/api/trace/evt-1', title: '' },
          { index: 1, href: '/api/trace/evt-1?t=1', title: '110 km' },
        ]}
      />
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});
