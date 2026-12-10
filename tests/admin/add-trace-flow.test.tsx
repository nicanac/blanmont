/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { TraceLinkPrefill, TraceLinkPrefillResult } from '@/app/features/admin/trace-link';

// Link-first « Ajouter un parcours »: the link fills the form, the admin adjusts, then saves.

const prefillAction = vi.fn<(url: unknown) => Promise<TraceLinkPrefillResult>>();
vi.mock('@/app/admin/add-trace/actions', () => ({
  prefillTraceFromLinkAction: (url: unknown) => prefillAction(url),
  findSimilarTracesAction: vi.fn(async () => []),
}));
vi.mock('next/dynamic', () => ({
  default: () => (props: { summaryPolyline?: string }) => (
    <div data-testid="map-preview" data-polyline={props.summaryPolyline ?? ''} />
  ),
}));
vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import AddTraceFlow from '@/app/features/admin/components/AddTraceFlow';
import AddTraceForm, { trackPreview } from '@/app/features/admin/components/AddTraceForm';
import { pick, selectValue } from '@/tests/utils/select';

const LINK = 'https://connect.garmin.com/app/course/532374522';
const PREFILL: TraceLinkPrefill = {
  source: 'garmin',
  url: LINK,
  name: 'NordEst Tirlemont 105km',
  distanceKm: 104.7,
  elevationM: 523,
  direction: 'North-East',
  start: 'Blanmont',
  end: 'Blanmont',
  surfaceType: 'route',
  polyline: 'encoded-line',
  gpxContent: '<gpx><trk><trkseg><trkpt lat="50.6" lon="4.6"/></trkseg></trk></gpx>',
};

const fetchMock = vi.fn();

beforeEach(() => {
  prefillAction.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function pasteAndRead(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/), text);
  await user.click(screen.getByRole('button', { name: 'Lire le lien' }));
}

describe('AddTraceFlow', () => {
  it('shows indeterminate progress while reading a link, then removes it on failure', async () => {
    const user = userEvent.setup();
    let finish!: (value: TraceLinkPrefillResult) => void;
    prefillAction.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    render(<AddTraceFlow />);
    await pasteAndRead(user, LINK);
    expect(screen.getByRole('progressbar', { name: /Lecture du lien Garmin Connect/ })).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByRole('button', { name: 'Saisir à la main' })).toBeDisabled();
    await act(async () => finish({ ok: false, reason: 'unreadable', error: 'Parcours indisponible.' }));
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Parcours indisponible.');
    expect(screen.getByRole('button', { name: 'Saisir à la main' })).toBeEnabled();
  });

  it('asks for the link first, with manual entry one click away', () => {
    render(<AddTraceFlow />);
    expect(screen.getByRole('heading', { name: 'Lien du parcours' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/)).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Saisir à la main' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Nom du parcours')).toBeNull();
  });

  it('prefills every field from the link, then saves the adjusted trace', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValue({ ok: true, prefill: PREFILL });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 'trace_abc' }), { status: 200 }));
    render(<AddTraceFlow />);

    await pasteAndRead(user, LINK);

    expect(prefillAction).toHaveBeenCalledWith(LINK);
    const heading = await screen.findByRole('heading', { name: 'Vérifier et compléter' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('Prérempli depuis Garmin Connect.')).toBeInTheDocument();
    expect(screen.getByText(/nom, distance, dénivelé, direction, départ, arrivée, terrain et tracé\./)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nom du parcours/)).toHaveValue('NordEst Tirlemont 105km');
    expect(screen.getByLabelText('Distance (km)')).toHaveValue(104.7);
    expect(screen.getByLabelText('Dénivelé positif (m)')).toHaveValue(523);
    expect(selectValue(screen.getByLabelText('Direction'))).toBe('North-East');
    expect(screen.getByLabelText('Départ')).toHaveValue('Blanmont');
    expect(screen.getByLabelText('Arrivée')).toHaveValue('Blanmont');
    expect(selectValue(screen.getByLabelText('Type de terrain'))).toBe('route');
    expect(screen.getByLabelText('Lien du parcours en ligne')).toHaveValue(LINK);
    expect(screen.getByLabelText(/Date/)).toHaveValue(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date()));
    expect(screen.getByTestId('map-preview')).toHaveAttribute('data-polyline', 'encoded-line');

    // The admin adjusts what the link cannot know.
    await user.clear(screen.getByLabelText(/Nom du parcours/));
    await user.type(screen.getByLabelText(/Nom du parcours/), 'Tirlemont par la Gette');
    pick(screen.getByLabelText('Note globale'), '⭐⭐⭐⭐');
    await user.click(screen.getByRole('button', { name: 'Ajouter le parcours' }));

    await screen.findByRole('heading', { name: 'Parcours ajouté' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/admin/add-trace');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      name: 'Tirlemont par la Gette',
      distance: 104.7,
      elevation: 523,
      direction: 'North-East',
      start: 'Blanmont',
      end: 'Blanmont',
      surfaceType: 'route',
      rating: '⭐⭐⭐⭐',
      komootLink: LINK,
      gpxContent: PREFILL.gpxContent,
    });
    // The full GPX carries the line: no separate polyline.
    expect(body.polyline).toBeUndefined();

    expect(screen.getByText('« Tirlemont par la Gette » est dans le catalogue des parcours.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir la fiche' })).toHaveAttribute('href', '/traces/trace_abc');
    expect(screen.getByRole('link', { name: 'Modifier' })).toHaveAttribute('href', '/admin/traces/trace_abc/edit');

    await user.click(screen.getByRole('button', { name: 'Ajouter un autre parcours' }));
    expect(screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/)).toHaveValue('');
  });

  it('sends the link line when the source gives no GPX (Strava)', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValue({
      ok: true,
      prefill: { source: 'strava', url: 'https://www.strava.com/activities/42', name: 'Boucle', polyline: 'line', date: '2026-11-28' },
    });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, id: 't1' }), { status: 200 }));
    render(<AddTraceFlow />);

    await pasteAndRead(user, 'https://www.strava.com/activities/42');
    expect(await screen.findByLabelText(/Date/)).toHaveValue('2026-11-28');
    await user.click(screen.getByRole('button', { name: 'Ajouter le parcours' }));

    await screen.findByRole('heading', { name: 'Parcours ajouté' });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body.polyline).toBe('line');
    expect(body.gpxContent).toBeUndefined();
  });

  it('keeps the link to change it, and the form values come from the new link', async () => {
    const user = userEvent.setup();
    prefillAction
      .mockResolvedValueOnce({ ok: true, prefill: PREFILL })
      .mockResolvedValueOnce({ ok: true, prefill: { ...PREFILL, url: 'https://connect.garmin.com/app/course/2', name: 'Pré Noël' } });
    render(<AddTraceFlow />);

    await pasteAndRead(user, LINK);
    await user.click(await screen.findByRole('button', { name: 'Changer de lien' }));

    const input = screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/);
    expect(input).toHaveValue(LINK);
    await user.clear(input);
    await pasteAndRead(user, 'https://connect.garmin.com/app/course/2');
    expect(await screen.findByLabelText(/Nom du parcours/)).toHaveValue('Pré Noël');
  });

  it('explains an unreadable link and lets the admin go on by hand with it', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValue({
      ok: false,
      reason: 'unreadable',
      error: 'Garmin Connect n’a pas renvoyé ce parcours.',
    });
    render(<AddTraceFlow />);

    await pasteAndRead(user, LINK);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Garmin Connect n’a pas renvoyé ce parcours.');
    expect(screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/)).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Continuer à la main avec ce lien' }));
    expect(await screen.findByRole('heading', { name: 'Détails du parcours' })).toBeInTheDocument();
    expect(screen.getByLabelText('Lien du parcours en ligne')).toHaveValue(LINK);
    expect(screen.getByText('Le lien n’a pas pu être lu : il est gardé comme lien du parcours.')).toBeInTheDocument();
  });

  it('offers the Strava connection when Strava needs it', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValue({
      ok: false,
      reason: 'strava-auth',
      error: 'Connectez Strava, puis revenez sur cette page.',
      stravaAuthUrl: 'https://www.strava.com/oauth/authorize?client_id=1',
    });
    render(<AddTraceFlow />);

    await pasteAndRead(user, 'https://www.strava.com/activities/42');

    expect(await screen.findByRole('link', { name: 'Connecter Strava' })).toHaveAttribute(
      'href',
      'https://www.strava.com/oauth/authorize?client_id=1'
    );
  });

  it('refuses text with no link without calling the server', async () => {
    const user = userEvent.setup();
    render(<AddTraceFlow />);

    await pasteAndRead(user, 'tour de samedi');

    expect(await screen.findByRole('alert')).toHaveTextContent('Collez un lien complet');
    expect(prefillAction).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Continuer à la main/ })).toBeNull();
  });

  it('does not offer manual continuation for garmin-activity or blocked-link errors', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValueOnce({
      ok: false,
      reason: 'garmin-activity',
      error: 'Garmin Connect ne partage pas le tracé d’une activité.',
    });
    render(<AddTraceFlow />);

    await pasteAndRead(user, 'https://connect.garmin.com/modern/activity/123');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Garmin Connect ne partage pas/);
    expect(screen.queryByRole('button', { name: /Continuer à la main/ })).toBeNull();

    prefillAction.mockResolvedValueOnce({
      ok: false,
      reason: 'blocked-link',
      error: 'Lien de prévisualisation Google Drive.',
    });
    const input = screen.getByLabelText(/Lien Garmin Connect, Komoot, Strava/);
    await user.clear(input);
    await pasteAndRead(user, 'https://drive.google.com/file/d/abc/view');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Google Drive/);
    expect(screen.queryByRole('button', { name: /Continuer à la main/ })).toBeNull();
  });

  it('opens an empty form for manual entry, with the way back to a link', async () => {
    const user = userEvent.setup();
    render(<AddTraceFlow />);

    await user.click(screen.getByRole('button', { name: 'Saisir à la main' }));

    expect(screen.getByRole('heading', { name: 'Détails du parcours' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nom du parcours/)).toHaveValue('');
    expect(screen.getByLabelText('Importer un fichier GPX')).toBeInTheDocument();
    expect(screen.queryByTestId('map-preview')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Partir d’un lien' }));
    expect(screen.getByRole('heading', { name: 'Lien du parcours' })).toBeInTheDocument();
  });

  it('shows the field messages of a refused save', async () => {
    const user = userEvent.setup();
    prefillAction.mockResolvedValue({ ok: true, prefill: PREFILL });
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'Validation failed', details: [{ message: 'Date must be in YYYY-MM-DD format' }] }), {
        status: 400,
      })
    );
    render(<AddTraceFlow />);

    await pasteAndRead(user, LINK);
    await user.click(await screen.findByRole('button', { name: 'Ajouter le parcours' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez les champs : Date must be in YYYY-MM-DD format');
    expect(screen.queryByRole('heading', { name: 'Parcours ajouté' })).toBeNull();
  });
});

const CLIMB_GPX =
  '<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Montée</name><trkseg>' +
  '<trkpt lat="50.6231" lon="4.6422"><ele>110</ele></trkpt>' +
  '<trkpt lat="50.6331" lon="4.6422"><ele>140</ele></trkpt>' +
  '<trkpt lat="50.6431" lon="4.6422"><ele>175</ele></trkpt>' +
  '</trkseg></trk></gpx>';

describe('AddTraceForm preview before saving', () => {
  it('shows GPX processing and releases the form when the file cannot be read', async () => {
    const user = userEvent.setup();
    let failRead!: () => void;
    const read = vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
      failRead = () => { this.dispatchEvent(new ProgressEvent('error')); };
    });
    try {
      render(<AddTraceForm />);
      await user.upload(screen.getByLabelText('Importer un fichier GPX'), new File(['gpx'], 'route.gpx'));
      expect(screen.getByRole('progressbar', { name: 'Lecture et analyse du fichier GPX…' })).not.toHaveAttribute('aria-valuenow');
      expect(screen.getByRole('button', { name: 'Ajouter le parcours' })).toBeDisabled();
      act(() => failRead());
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Impossible de lire le fichier GPX.');
      expect(screen.getByRole('button', { name: 'Ajouter le parcours' })).toBeEnabled();
    } finally {
      read.mockRestore();
    }
  });

  it('reads the elevation profile and the departure from the GPX', () => {
    const preview = trackPreview(CLIMB_GPX, '');
    expect(preview.start).toEqual([50.6231, 4.6422]);
    expect(preview.profile).toHaveLength(3);
    expect(preview.profile[0][1]).toBe(110);
    expect(preview.profile[2][1]).toBe(175);
    // A polyline alone has a departure but no altitude.
    expect(trackPreview(null, '_p~iF~ps|U_ulLnnqC')).toEqual({ profile: [], start: [38.5, -120.2] });
  });

  it('shows the elevation profile of a GPX prefill above the form', () => {
    render(<AddTraceForm prefill={{ source: 'komoot', url: 'https://www.komoot.com/tour/1', gpxContent: CLIMB_GPX } as TraceLinkPrefill} />);
    expect(screen.getByRole('region', { name: 'Profil altimétrique' })).toBeTruthy();
  });
});
