/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/features/import/components/TracePreviewForm', () => ({ default: () => null }));
vi.mock('@/app/import/garmin/actions', () => ({
  importGpxTraceAction: vi.fn(),
  fetchGarminActivityAction: vi.fn(),
}));
vi.mock('@/app/import/strava/actions', () => ({
  deleteTraceAction: vi.fn(),
  getStravaAuthLink: vi.fn(async () => 'https://www.strava.com/oauth/authorize'),
  fetchStravaActivityAction: vi.fn(),
  importStravaTraceAction: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/app/import/strava/ImportForm', () => ({ default: () => null }));

import GarminImportPage from '@/app/import/garmin/page';
import StravaImportPage from '@/app/import/strava/page';

describe('tool pages share one head (#302)', () => {
  it('opens /import/garmin with the cartouche, a back link and a plain French mode switch (#342)', () => {
    const { container } = render(<GarminImportPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Importer un parcours' })).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Import GPX/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Retour aux parcours/ })).toHaveAttribute('href', '/traces');

    // No emoji in the controls, size written « Mo », space before the colon.
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(container.textContent).toMatch(/10\s*Mo/);
    expect(container.textContent).not.toContain('10MB');
    expect(screen.getByText(/Méthode d’import\s:/)).toBeInTheDocument();

    // The active mode is the ink button, not a red fill; switching moves it.
    const file = screen.getByRole('button', { name: 'Fichier GPX' });
    const link = screen.getByRole('button', { name: 'Lien' });
    expect(file).toHaveAttribute('aria-pressed', 'true');
    expect(file.className).not.toMatch(/bg-brand/);
    fireEvent.click(link);
    expect(link).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Lien de l’activité')).toBeInTheDocument();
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
