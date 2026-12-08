/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import SaturdayRideVoteCard from '@/app/admin/settings/components/SaturdayRideVoteCard';

const fetchMock = vi.fn();

const json = (body: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

describe('Admin settings: « Vote du parcours du samedi »', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(json({ settings: { enabled: true, updatedAt: '' } }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows active state and a link to /saturday-ride when enabled', async () => {
    render(<SaturdayRideVoteCard />);
    const sw = await screen.findByRole('switch', { name: 'Afficher en fin de sondage' });
    await waitFor(() => expect(sw).not.toBeDisabled());
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Activé')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voir \/saturday-ride/ })).toHaveAttribute(
      'href',
      '/saturday-ride'
    );
  });

  it('toggles via PUT and persists the new state', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ settings: { enabled: true, updatedAt: '' } }))
      .mockResolvedValueOnce(json({ settings: { enabled: false, updatedAt: 'x' } }));

    render(<SaturdayRideVoteCard />);
    const sw = await screen.findByRole('switch', { name: 'Afficher en fin de sondage' });
    await waitFor(() => expect(sw).not.toBeDisabled());

    await userEvent.click(sw);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Vote du parcours du samedi désactivé.')
    );
    const [, init] = fetchMock.mock.calls[1];
    expect(init).toMatchObject({ method: 'PUT', body: JSON.stringify({ enabled: false }) });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Désactivé')).toBeInTheDocument();
  });

  it('rolls back on save failure and shows an error toast', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ settings: { enabled: true, updatedAt: '' } }))
      .mockResolvedValueOnce(json({}, false));

    render(<SaturdayRideVoteCard />);
    const sw = await screen.findByRole('switch', { name: 'Afficher en fin de sondage' });
    await waitFor(() => expect(sw).not.toBeDisabled());

    await userEvent.click(sw);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Impossible d'enregistrer le réglage.")
    );
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('stays safe on empty JSON responses and alerts on fetch failure', async () => {
    fetchMock.mockResolvedValueOnce(json({}));
    const { rerender } = render(<SaturdayRideVoteCard />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();

    fetchMock.mockResolvedValueOnce(json({}, false));
    rerender(<SaturdayRideVoteCard key="err" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger le réglage.');
  });
});
