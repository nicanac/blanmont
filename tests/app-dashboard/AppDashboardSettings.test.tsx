/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

const updateAppDashboardAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/actions', () => ({ updateAppDashboardAction }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import AppDashboardSettings from '@/app/components/app-dashboard/AppDashboardSettings';

/** « Mon tableau de bord » settings on /profile (docs/pwa.md « Mon tableau »). */

const labels = () => within(screen.getByRole('list')).getAllByRole('switch').map((s) => s.closest('li')!.querySelector('label span')!.textContent);

afterEach(() => {
  vi.clearAllMocks();
});

describe('AppDashboardSettings', () => {
  it('starts from the stored blocks, in order, the others switched off', () => {
    render(<AppDashboardSettings stored={['carre-vert', 'sondage']} />);
    expect(labels().slice(0, 3)).toEqual(['Carré Vert', 'Sondage du week-end', 'Prochain départ']);
    expect(screen.getByRole('switch', { name: /Carré Vert/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Prochain départ/ })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Mon tableau de bord' })).toBeInTheDocument();
  });

  it('starts from the default blocks when nothing is stored', () => {
    render(<AppDashboardSettings stored={undefined} />);
    expect(screen.getAllByRole('switch').filter((s) => (s as HTMLInputElement).checked)).toHaveLength(6);
  });

  it('moves a block, keeps the focus on the pressed button and announces the new place once', () => {
    render(<AppDashboardSettings stored={['depart', 'sondage', 'calendrier']} />);
    const up = screen.getByRole('button', { name: 'Monter « Sondage du week-end »' });
    up.focus();
    fireEvent.click(up);
    expect(labels().slice(0, 2)).toEqual(['Sondage du week-end', 'Prochain départ']);
    expect(screen.getByRole('status')).toHaveTextContent('« Sondage du week-end » en position 1 sur 8.');
    // At the top « Monter » does nothing: the focus moves to its twin « Descendre ».
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Descendre « Sondage du week-end »' }));
    expect(screen.getByRole('button', { name: 'Monter « Sondage du week-end »' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('saves the switched-on blocks in their order', async () => {
    updateAppDashboardAction.mockResolvedValue({ success: true });
    render(<AppDashboardSettings stored={['depart', 'sondage']} />);
    fireEvent.click(screen.getByRole('switch', { name: /Carré Vert/ }));
    expect(screen.getByRole('status')).toHaveTextContent('« Carré Vert » affiché sur votre tableau.');
    fireEvent.click(screen.getByRole('button', { name: 'Descendre « Prochain départ »' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(updateAppDashboardAction).toHaveBeenCalledWith({ widgets: ['sondage', 'depart', 'carre-vert'] })
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Votre tableau est enregistré.'));
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  it('keeps at least one block', () => {
    render(<AppDashboardSettings stored={['sondage']} />);
    fireEvent.click(screen.getByRole('switch', { name: /Sondage du week-end/ }));
    expect(screen.getByText('Gardez au moins un bloc sur votre tableau.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  it('shows the server refusal', async () => {
    updateAppDashboardAction.mockResolvedValue({ success: false, error: 'Vous devez être connecté.' });
    render(<AppDashboardSettings stored={['sondage']} />);
    fireEvent.click(screen.getByRole('switch', { name: /Photos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Vous devez être connecté.'));
  });
});
