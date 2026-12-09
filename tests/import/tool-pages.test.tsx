/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
const redirectSpy = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  })
);
vi.mock('next/navigation', () => ({ redirect: redirectSpy }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/features/import/components/TracePreviewForm', () => ({ default: () => null }));
vi.mock('@/app/import/garmin/actions', () => ({
  importGpxTraceAction: vi.fn(),
  fetchGarminActivityAction: vi.fn(),
  fetchGarminCourseAction: vi.fn(),
}));
vi.mock('@/app/import/strava/actions', () => ({
  deleteTraceAction: vi.fn(),
  getStravaAuthLink: vi.fn(async () => 'https://www.strava.com/oauth/authorize'),
  fetchStravaActivityAction: vi.fn(),
  importStravaTraceAction: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/app/import/strava/ImportForm', () => ({ default: () => null }));
const sessionUser = vi.hoisted(() => ({ current: { uid: 'admin', isAdmin: true } as unknown }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: vi.fn(async () => sessionUser.current) }));

import AdminTraceImportPage from '@/app/admin/traces/import/page';
import GarminImportRedirect from '@/app/import/garmin/page';
import StravaImportPage from '@/app/import/strava/page';

describe('tool pages share one head (#302)', () => {
  it('opens the back-office import with the admin header, the link method first and selected (#342)', () => {
    const { container } = render(<AdminTraceImportPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Importer un parcours' })).toBeInTheDocument();
    // Back to the back-office hub it was opened from, not the public catalogue.
    expect(screen.getByRole('link', { name: /Retour aux traces et parcours/ })).toHaveAttribute('href', '/admin/traces');

    // No emoji in the controls, space before the colon.
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(screen.getByText(/Méthode d’import\s:/)).toBeInTheDocument();

    // « Lien » comes first and is the default; the active mode is the ink button, not a red fill.
    const [first, second] = within(screen.getByRole('group', { name: /Méthode d’import/ })).getAllByRole('button');
    expect(first).toHaveAccessibleName('Lien');
    expect(second).toHaveAccessibleName('Fichier GPX');
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(first.className).not.toMatch(/bg-brand/);
    expect(screen.getByLabelText('Lien du parcours ou de l’activité')).toBeInTheDocument();

    // Switching shows the GPX drop zone, size written « Mo ».
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-pressed', 'true');
    expect(container.textContent).toMatch(/10\s*Mo/);
    expect(container.textContent).not.toContain('10MB');
  });

  it('sends the old /import/garmin address to the back-office import', () => {
    expect(() => GarminImportRedirect()).toThrow(/NEXT_REDIRECT/);
    expect(redirectSpy).toHaveBeenCalledWith('/admin/traces/import');
  });

  it('keeps /import/strava for admins: visitors go to login, members back to the routes', async () => {
    sessionUser.current = null;
    await expect(StravaImportPage()).rejects.toThrow(/NEXT_REDIRECT/);
    expect(redirectSpy).toHaveBeenCalledWith('/login?redirect=/import/strava');
    sessionUser.current = { uid: 'm1', email: 'membre@example.org', isAdmin: false };
    await expect(StravaImportPage()).rejects.toThrow(/NEXT_REDIRECT/);
    expect(redirectSpy).toHaveBeenCalledWith('/traces');
    sessionUser.current = { uid: 'admin', isAdmin: true };
  });

  it('opens /import/strava with the same head and the shared red button, no Strava orange', async () => {
    const { container } = render(await StravaImportPage());

    expect(screen.getByRole('heading', { level: 1, name: 'Connexion à Strava' })).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Import Strava/)).toBeInTheDocument();
    const connect = screen.getByRole('link', { name: 'Se connecter avec Strava' });
    expect(connect.className).toMatch(/bg-brand/);
    expect(container.innerHTML).not.toContain('#fc4c02');
    expect(container.innerHTML).not.toContain('min-h-screen');
  });
});