/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DashboardVersionCard from '@/app/admin/settings/components/DashboardVersionCard';

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('DashboardVersionCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads v1, switches to v2, reveals direct V2 link, and switches back to v1', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ settings: { version: 'v1', updatedAt: '' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ settings: { version: 'v2', updatedAt: '2026-12-01T12:00:00Z' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ settings: { version: 'v1', updatedAt: '2026-12-01T12:01:00Z' } }),
      });

    vi.stubGlobal('fetch', fetchMock);

    render(<DashboardVersionCard />);

    const toggle = (await screen.findByLabelText(/Activer le Tableau de bord V2/i)) as HTMLInputElement;
    await waitFor(() => expect(toggle.disabled).toBe(false));
    expect(toggle.checked).toBe(false);
    expect(screen.queryByRole('link', { name: /Ouvrir le tableau de bord V2/i })).toBeNull();

    await userEvent.click(toggle);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/dashboard-settings',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ version: 'v2' }),
        })
      )
    );
    expect(toggle.checked).toBe(true);
    expect(
      screen.getByRole('link', { name: /Ouvrir le tableau de bord V2/i }).getAttribute('href')
    ).toBe('/admin/v2');
    expect(toastMock.success).toHaveBeenCalledWith('Tableau de bord V2 activé.');

    await userEvent.click(toggle);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/dashboard-settings',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ version: 'v1' }),
        })
      )
    );
    expect(toggle.checked).toBe(false);
    expect(toastMock.success).toHaveBeenCalledWith('Retour au tableau de bord V1.');
  });

  it('shows an error alert when initial settings fail to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 500,
      })
    );

    render(<DashboardVersionCard />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Impossible de charger le réglage');
  });
});
