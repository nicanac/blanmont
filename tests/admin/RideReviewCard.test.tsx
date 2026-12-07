/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import RideReviewCard from '@/app/admin/settings/components/RideReviewCard';

const fetchMock = vi.fn();

const json = (body: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

describe('Admin settings: « Avis après la sortie »', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(json({ settings: { closeWeekday: 4, updatedAt: '' } }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the closing weekday and what it means for a Saturday ride', async () => {
    render(<RideReviewCard />);
    expect(await screen.findByText(/jusqu’au jeudi soir suivant/)).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument(); // Saturday to Thursday: 5 days
    expect(screen.getByRole('combobox', { name: 'Ouvert jusqu’au' })).toHaveTextContent('Jeudi');
  });

  it('saves another weekday', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ settings: { closeWeekday: 4, updatedAt: '' } }))
      .mockResolvedValueOnce(json({ settings: { closeWeekday: 6, updatedAt: 'x' } }));
    render(<RideReviewCard />);
    const combo = await screen.findByRole('combobox', { name: 'Ouvert jusqu’au' });
    await waitFor(() => expect(combo).not.toBeDisabled());

    await userEvent.click(combo);
    await userEvent.click(await screen.findByRole('option', { name: 'Samedi' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Avis ouverts jusqu’au samedi.'));
    const [, init] = fetchMock.mock.calls[1];
    expect(init).toMatchObject({ method: 'PUT', body: JSON.stringify({ closeWeekday: 6 }) });
    expect(screen.getByText(/jusqu’au samedi soir suivant/)).toBeInTheDocument();
  });

  it('says so when the setting cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(json({}, false));
    render(<RideReviewCard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger le réglage.');
  });
});
