/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, refresh: nav.refresh }),
  usePathname: () => '/admin/traces',
  redirect: nav.redirect,
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
// Leaflet needs a real browser: the map is not under test here.
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="map-preview" /> }));

import AdminTraceEditPage from '@/app/admin/traces/[id]/edit/page';
import TraceEditRedirect from '@/app/traces/[id]/edit/page';

const trace = {
  id: 'trace_01',
  name: 'Blanmont Namur',
  distance: 87,
  elevation: 508,
  direction: 'Sud-Est',
  status: 'Done',
  polyline: '_p~iF~ps|U_ulLnnqC',
  mapUrl: 'https://connect.garmin.com/app/course/532931468',
};

/** A promise `use()` can read synchronously, as in the framework. */
function resolvedParams(id: string): Promise<{ id: string }> {
  const value = { id };
  return Object.assign(Promise.resolve(value), { status: 'fulfilled' as const, value });
}

describe('Route sheet editor in the back office', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => trace })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not give a status to a route that has none', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: true, json: async () => ({ ...trace, status: undefined }) }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminTraceEditPage params={resolvedParams('trace_01')} />);
    expect(await screen.findByLabelText('Statut')).toHaveTextContent('Sans statut');
    fireEvent.click(screen.getAllByRole('button', { name: /Enregistrer/ })[0]);
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true));
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).not.toHaveProperty('status');
  });

  it('uses the admin compact header, the sheet band with its field groups and the track panel', async () => {
    render(<AdminTraceEditPage params={resolvedParams('trace_01')} />);
    await screen.findByRole('heading', { level: 1, name: 'Modifier le parcours' });

    expect(screen.getByRole('link', { name: /Retour à la fiche du parcours/ })).toHaveAttribute('href', '/traces/trace_01');
    // Dashboard split: the sheet band and the track card, each with its h2; the field groups one level down.
    for (const title of ['Fiche du parcours', 'Tracé']) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    for (const title of ['Identité', 'Profil', 'Terrain et évaluation', 'Description', 'Liens']) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }
    // The track panel shows the saved polyline and its figures.
    expect(screen.getByTestId('map-preview')).toBeInTheDocument();
    expect(screen.getByText('87 km')).toBeInTheDocument();
    expect(screen.getByText('508 m')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer les modifications' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: /Supprimer le parcours/ })).toBeInTheDocument();
  });

  it('sends the old /traces/[id]/edit address to the back office', async () => {
    await expect(TraceEditRedirect({ params: Promise.resolve({ id: 'trace_01' }) })).rejects.toThrow(/NEXT_REDIRECT/);
    expect(nav.redirect).toHaveBeenCalledWith('/admin/traces/trace_01/edit');
  });

  it('warns and blocks saving when an activity or Google Drive viewer link is entered on edit', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/traces/trace_01' && (!init?.method || init.method === 'GET')) {
        return { ok: true, json: async () => trace };
      }
      return { ok: true, json: async () => ({ success: true }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminTraceEditPage params={resolvedParams('trace_01')} />);
    await screen.findByRole('heading', { level: 1, name: 'Modifier le parcours' });

    const gpxInput = screen.getByLabelText('Lien GPX externe');
    fireEvent.change(gpxInput, { target: { value: 'https://www.strava.com/activities/12345' } });
    fireEvent.blur(gpxInput);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Lien d’activité Strava/);
    expect(gpxInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0)
    );

    const mapInput = screen.getByLabelText(/Lien carte externe/);
    fireEvent.change(gpxInput, { target: { value: '' } });
    fireEvent.change(mapInput, { target: { value: 'https://www.strava.com/routes/42' } });
    fireEvent.blur(mapInput);
    expect(await screen.findByText(/Parcours Strava/)).toBeInTheDocument();
  });
});
