/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PointageExpressClient from '@/app/admin/pointage-express/PointageExpressClient';
import type { CalendarEvent, Member } from '@/app/types';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('@/app/utils/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/utils/date')>()),
  getTodayIso: () => '2026-11-28',
}));

const ride = (id: string, isoDate: string): CalendarEvent =>
  ({ id, isoDate, location: 'Blanmont', departure: '8h30', distances: '', address: '', remarks: '', alternative: '', group: '' }) as CalendarEvent;
const member = (id: string, name: string, preferredGroup: Member['preferredGroup']): Member =>
  ({ id, name, role: ['Membre'], bio: '', photoUrl: '', preferredGroup }) as Member;

const EVENTS = [ride('sat', '2026-11-28')];
const MEMBERS = [member('ana', 'Ana Velo', 'A'), member('bob', 'Bob Sprint', 'A'), member('dan', 'Dan Plat', 'C')];
const TICKED = { sat: { ana: { name: 'Ana Velo', group: 'A', markedAt: 'x' } } };

describe('Pointage Express: counters in the header, compact filters', () => {
  beforeEach(() => {
    delete (window as any).location;
    (window as any).location = new URL('https://blanmont.be/admin/pointage-express');
    global.fetch = vi.fn(async () => Response.json({ success: true })) as any;
  });

  it('prints the riders at the start beside the title and the split per group underneath', () => {
    render(<PointageExpressClient initialEvents={EVENTS} members={MEMBERS} initialAttendanceMap={TICKED} />);

    const header = document.getElementById('pointage-express-header') as HTMLElement;
    expect(within(header).getByRole('heading', { level: 1, name: 'Pointage Express' })).toBeInTheDocument();
    expect(document.getElementById('pointage-express-present')).toHaveTextContent(/1\s*\/ 3\s*présent$/);
    // One figure per group, zero groups included.
    const figures = within(header).getAllByRole('term').map((dt) => dt.textContent);
    expect(figures).toContain('VTT');
    // The old counters box and its « Présents » label are gone from the page body.
    expect(screen.queryByText('Présents')).not.toBeInTheDocument();
  });

  it('filters by check-in state and by group together, in two named rows', () => {
    render(<PointageExpressClient initialEvents={EVENTS} members={MEMBERS} initialAttendanceMap={TICKED} />);

    const status = screen.getByRole('group', { name: 'Filtrer par statut de pointage' });
    const groups = screen.getByRole('group', { name: 'Filtrer par groupe' });
    // Only groups that have riders are offered, with their size.
    expect(within(groups).getAllByRole('button')).toHaveLength(3);

    fireEvent.click(within(status).getByRole('button', { name: /^À pointer\s*2$/ }));
    expect(screen.queryByText('Ana Velo')).not.toBeInTheDocument();
    expect(screen.getByText('Bob Sprint')).toBeInTheDocument();
    expect(screen.getByText('Dan Plat')).toBeInTheDocument();

    const groupA = within(groups).getAllByRole('button')[1];
    fireEvent.click(groupA);
    expect(groupA).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Bob Sprint')).toBeInTheDocument();
    expect(screen.queryByText('Dan Plat')).not.toBeInTheDocument();
  });

  it('uses the compact chip size: 36px, one line', () => {
    render(<PointageExpressClient initialEvents={EVENTS} members={MEMBERS} initialAttendanceMap={TICKED} />);
    const chip = within(screen.getByRole('group', { name: 'Filtrer par statut de pointage' })).getByRole('button', {
      name: /^Tous\s*3$/,
    });
    expect(chip.className).toContain('min-h-9');
    expect(chip.className).toContain('whitespace-nowrap');
    expect(chip.className).not.toContain('min-h-11');
  });
});
