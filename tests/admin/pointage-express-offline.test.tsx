/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PointageExpressClient from '@/app/admin/pointage-express/PointageExpressClient';
import type { CalendarEvent, Member } from '@/app/types';
import { TICK_QUEUE_KEY, updateTickQueue } from '@/app/admin/pointage-express/lib/tick-queue-store';
import { toast } from 'sonner';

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

const events: CalendarEvent[] = [
  { address: '', remarks: '', alternative: '', group: '', id: 'ev1', isoDate: '2026-12-05', location: 'Blanmont', departure: '8h30', distances: '80 km' },
];
const members: Member[] = [
  { id: 'm1', name: 'Ana Rider', role: ['Membre'], bio: '', photoUrl: '', preferredGroup: 'A' },
  { id: 'm2', name: 'Bob Rider', role: ['Membre'], bio: '', photoUrl: '', preferredGroup: 'B' },
];

const setOnline = (online: boolean): void => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
};

const renderSheet = (): ReturnType<typeof render> =>
  render(<PointageExpressClient initialEvents={events} members={members} initialAttendanceMap={{}} />);

const toggleOf = (name: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('Pointage Express offline queue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    updateTickQueue(() => []);
    setOnline(true);
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
  });
  afterEach(() => setOnline(true));

  it('keeps a tick on the device when the network is down and shows it pending', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    renderSheet();
    fireEvent.click(toggleOf('Ana Rider'));

    await waitFor(() => expect(screen.getByText('1 en attente de synchro')).toBeInTheDocument());
    expect(screen.getByText('En attente')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(TICK_QUEUE_KEY) ?? '[]')[0]).toMatchObject({ memberId: 'm1', action: 'add' });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('does not even try the network when the browser says offline', async () => {
    setOnline(false);
    renderSheet();
    fireEvent.click(toggleOf('Bob Rider'));
    await waitFor(() => expect(screen.getByText('1 en attente de synchro')).toBeInTheDocument());
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends the waiting ticks when the network comes back, in order, as target states', async () => {
    setOnline(false);
    renderSheet();
    fireEvent.click(toggleOf('Ana Rider'));
    await waitFor(() => expect(screen.getByText('1 en attente de synchro')).toBeInTheDocument());

    setOnline(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => expect(localStorage.getItem(TICK_QUEUE_KEY)).toBeNull());
    const body = JSON.parse((global.fetch as any).mock.calls[0][1].body);
    expect(body).toMatchObject({ eventId: 'ev1', memberId: 'm1', action: 'add' });
    // Still ticked once the overlay is gone: the server's state was laid into the sheet.
    expect(screen.getByRole('button', { name: /^Pointés/ })).toHaveTextContent('1');
    expect(screen.queryByText(/en attente de synchro/)).toBeNull();
  });

  it('replays a queue left by an earlier visit on load, and unticks a rider the server refuses', async () => {
    localStorage.setItem(
      TICK_QUEUE_KEY,
      JSON.stringify([
        { eventId: 'ev1', isoDate: '2026-12-05', memberId: 'm2', name: 'Bob Rider', group: 'B', action: 'add', tagSig: 'bad', queuedAt: '2026-12-05T08:00:00Z' },
      ])
    );
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ code: 'tag-invalid' }) });
    renderSheet();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Bob Rider')));
    expect(localStorage.getItem(TICK_QUEUE_KEY)).toBeNull();
    expect(screen.getByRole('button', { name: /^Pointés/ })).toHaveTextContent('0');
  });

  it('keeps the queue when the session expired', async () => {
    localStorage.setItem(
      TICK_QUEUE_KEY,
      JSON.stringify([{ eventId: 'ev1', isoDate: '2026-12-05', memberId: 'm1', name: 'Ana Rider', group: 'A', action: 'add', queuedAt: 't' }])
    );
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    renderSheet();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Session expirée')));
    expect(screen.getByText('1 en attente de synchro')).toBeInTheDocument();
  });
});
