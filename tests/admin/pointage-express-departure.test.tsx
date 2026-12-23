/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PointageExpressClient from '@/app/admin/pointage-express/PointageExpressClient';
import type { CalendarEvent, Member } from '@/app/types';
import type { PollRespondent } from '@/app/lib/poll-attendance';
import { updateTickQueue } from '@/app/admin/pointage-express/lib/tick-queue-store';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({ toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// A past ride: the poll is not pre-checked automatically, so the sheet starts as given.
const events: CalendarEvent[] = [
  { address: '', remarks: '', alternative: '', group: '', id: 'ev1', isoDate: '2020-05-16', location: 'Blanmont', departure: '8h30', distances: '80 km' },
];
const members: Member[] = [
  { id: 'm1', name: 'Ana Rider', role: ['Membre'], bio: '', photoUrl: '', preferredGroup: 'A' },
  { id: 'm2', name: 'Bob Rider', role: ['Membre'], bio: '', photoUrl: '', preferredGroup: 'A' },
  { id: 'm3', name: 'Cy Rider', role: ['Membre'], bio: '', photoUrl: '', preferredGroup: 'VTT' },
];
const respondent = (memberId: string, name: string, group: string): PollRespondent =>
  ({ memberId, name, group, slotsLabel: 'Samedi' }) as PollRespondent;

const renderSheet = (attendance: Record<string, { name: string; group: string; markedAt: string }> = {}): ReturnType<typeof render> =>
  render(
    <PointageExpressClient
      initialEvents={events}
      members={members}
      initialAttendanceMap={{ ev1: attendance }}
      pollRespondents={{ ev1: [respondent('m1', 'Ana Rider', 'A'), respondent('m3', 'Cy Rider', 'VTT')] }}
      initialPollPrefilled={{ ev1: [] }}
    />
  );

const toggleOf = (name: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('Pointage Express departure', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    updateTickQueue(() => []);
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
  });

  it('shows a graduated departure bar against the riders the poll expects', () => {
    renderSheet({ m2: { name: 'Bob Rider', group: 'A', markedAt: 'x' } });
    const bar = screen.getByRole('progressbar', { name: 'Départ du peloton' });
    // Ana and Cy answered the poll, Bob came without answering: 1 of 3.
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    expect(screen.getByText('1 / 3 attendus')).toBeInTheDocument();
  });

  it('draws one ring per group with its reading', () => {
    renderSheet({ m2: { name: 'Bob Rider', group: 'A', markedAt: 'x' } });
    const rings = screen.getByRole('list', { name: 'Départs par groupe' });
    expect(within(rings).getByRole('img', { name: /: 1 pointé sur 2 attendus$/ })).toBeInTheDocument();
    expect(within(rings).getByRole('img', { name: 'VTT : 0 pointé sur 1 attendu' })).toBeInTheDocument();
  });

  it('announces the check-in state on the toggle and stamps a fresh check-in only', async () => {
    renderSheet({ m2: { name: 'Bob Rider', group: 'A', markedAt: 'x' } });
    const bob = toggleOf('Bob Rider');
    expect(bob).toHaveAttribute('aria-pressed', 'true');
    expect(bob.querySelector('.stamp-in')).toBeNull();

    fireEvent.click(toggleOf('Ana Rider'));
    await waitFor(() => expect(toggleOf('Ana Rider')).toHaveAttribute('aria-pressed', 'true'));
    expect(toggleOf('Ana Rider').querySelector('.stamp-in')).not.toBeNull();
    expect(toggleOf('Ana Rider').querySelector('.motion-reduce\\:animate-none')).not.toBeNull();
  });

  it('keeps the plain count when the poll has no answer', () => {
    render(<PointageExpressClient initialEvents={events} members={members} initialAttendanceMap={{}} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('0 au départ (0%)')).toBeInTheDocument();
  });
});
